# audit:meta

The first hour is generous and everything after it starves. My simulated player meets 44 new things (places, hammers, skins, crystals, rooms, ranks) in hour one, 5 to 12 an hour until hour six, then 2, 6, 3, 0, 0, 1. The cause is spacing and tiny numbers, not too few systems. The game already runs about 13 progress tracks whose steps read '+0.1% coins' or '4% wider', so another track laid on the same curve will not help. Biggest wins, in order: reprice the ladder so 12 places fill the first 10 hours, wake Titan ranks one at a time in the gaps between places, and make Radiants actually finishable. Draft 1 of docs/DESIGN_V7.md, which appeared while I was reviewing, puts place 9 at 12.5 to 15 hours, so this player (place 2) would not see the new places for days.

## [5] New places arrive too slowly, and four more at the end would not be seen for 12+ hours
A new place is the only event that changes the rock, crystals and scenery together, and the waits keep growing: 11 min, 49 min, 1.5 h, 2.5 h, 3.6 h, 5.0 h, 7.75 h. A player who spends freely on upgrades waits far longer: place 3 at 1.1 to 1.6 h, place 8 at 10 h or not within 12 h. What there is to look forward to: at 5 min, the vault, first dig boss and Drill hammer (very good). At 30 min, place 3 is still 20+ min away. At 1 h, place 4 in 30 min and the fever hammer at 1.9 h. At 3 h, places 6 and 7 plus one hammer. At 10 h, only level 40.
Evidence: Instrumented copy of tests/pacing.ts (audit/progression/out12.txt, sweep.ts, gaps.ts). Longest stretches with nothing new: 93 min before place 8, 61 min around level 30, 155 min before level 40. Draft section 6.3 sets places 9 to 12 at 750 to 1,800 min with prices from 6e11. Simulating prices close to that put place 9 at 11.1 h, place 10 at 14.9 h, and 11 and 12 beyond 16 h.
Files: src/data/catalog.ts:15-92 (unlockCost, baseValue), tests/pacing.test.ts PLACES, docs/DESIGN_V7.md 3.2 and 6.3
Fix: Keep the place numbers but reprice the whole ladder. Costs 1 to 12: 0, 60K, 1.5M, 10M, 55M, 240M, 1.1B, 4.5B, 20B, 100B, 500B, 2.5T. Base values: 10, 30, 80, 200, 450, 1000, 2200, 4800, 10000, 20000, 40000, 80000. With the Power maximums in the 'nothing to buy' finding, I simulated this: places open at 9 min, 26 min, 56 min, 1.5 h, 2.1 h, 2.9 h, 3.8 h, 4.9 h, 6.2 h, 8.6 h and 10.5 h. A freer spender gets place 12 at 14.8 h. No renumbering or save migration, only new test windows. It does lower the pay of places 5 to 8 for a save already there.

## [5] This player's next goal reads '1% saved': place 3 costs 58 times place 2
At level 5 in Basalt Cliffs the Map offers Sandstone Canyon at 3.5M while the wallet holds about 41K. The bar is empty and says '3.45M to go'. The step from 60K to 3.5M is 58x; later steps are 4x to 12x. The steepest climb in the game lands right after the first unlock, when a new player decides whether to stay.
Evidence: audit/progression/b-map.png ('NEXT STOP 3 OF 8, 3.45M to go', '1% saved', 'Unlock 3.5M'). Sim: 37 to 40 min in place 2 for a careful spender, 54 to 78 min for a free one, with all six Basalt crystals found by minute 13.
Files: src/data/catalog.ts:37, src/ui/sheetMap.ts
Fix: Price place 3 at 1.5M (26 min in the sim) and show the wait as something close. Put a slim 'Next: Sandstone Canyon 34%' strip on the objective bar whenever no goal is above 50%, fill the bar on a square-root scale so early progress shows, and give 25% / 50% / 75% saved marks a small prize each (1 key, 1 chest, 2x for 20 cracks).

## [4] Nothing to buy for 80 to 90 minutes before level 40, and the pacing test cannot see it
From about hour 9.7 to 11.3 Power is stuck at its rank maximum, Fortune is full (31) and Buddy is full (20). Coins pile up with nothing to spend them on. The guard test passes only because its simulated player never claims crystal shelves, which are worth +10% coins each and which every real player takes.
Evidence: With shelves claimed: 83, 79 and 93 min with nothing affordable (seeds 12345, 777, 4242), ending at 11.1 to 11.3 h. Power sat at its maximum for 42 to 47 min in one stretch; the test allows 30. tests/pacing.ts shop() has no claimShelf call.
Files: src/game/balance.ts:194 POWER_CAPS, tests/pacing.ts shop()
Fix: Set the Power maximums to 15 / 25 / 40 / 55 / 70 / 90 / 115 / 150 / no limit at levels 1, 5, 10, 15, 20, 25, 30, 35, 40. Simulated with the new ladder, the longest stretch at the maximum falls to 7 min and the longest with nothing to buy to 9 min. Make the test player claim shelves and open the vault, and later fight Titans and take Radiants.

## [4] The vault gives everything away in minutes, then pays duplicates for ever
The most exciting screen in the game burns out first. Half of the 15 skins arrive in the first five minutes and all the non-Celestial ones within about 70 min. After that nearly every key is a repeat that turns into dust with nothing left to buy. Thirty skins only move the problem to about 2.5 hours.
Evidence: 8 different skins from 14 opens in the first 5 min and 13 of 15 by 1.2 h. Over 12 h: 913 opens, 898 duplicates, 25,000 unused dust. Keys flow at 63 to 86 an hour (cracks 318, dig bosses 306, chests 167). Monte Carlo for a 30-skin pool: about 195 opens for every skin below Celestial, about 400 for all of them with crafting.
Files: src/vault/types.ts KEY_REWARD, CRACKS_PER_KEY, DUPLICATE_DUST; src/vault/model.ts openOne
Fix: Make duplicates the long game: each skin gets 5 stars (2, 4, 8, 16 and 30 copies, or dust), and every star visibly changes it: gilded head, swing trail, own impact burst, own sound, animated aura. Halve the flood: dig boss 1 key, a chest key only every second chest, 1 key per 35 cracks. Turn on the 10-open Epic guarantee from the first open, but start the pool with 2 Commons and 1 Rare so minute 5 does not spend half the collection.

## [4] Three systems fight over one hammer, so 'Brass Artisan at Lv 20' is a promise the player never sees
Power's headline reward is a new-looking hammer at levels 10, 20, 30 and 40. The moment any special hammer is equipped (the Drill, at about 6 min) that look is never shown again. The moment a vault skin is worn, the special hammer bought for 250 to 5,500 gems disappears too. With 30 skins there will be 44 hammer looks for one slot, and two of the three systems feel fake.
Evidence: src/game/balance.ts:362 hammerVisual returns the equipped hammer whenever it is not 'standard'. In a-main.png the stage shows the Magnet Mallet while the Power card says 'Lv 20: Brass Artisan'. h-power.png shows the Iron Pick as the big picture although the Magnet is in hand.
Files: src/game/balance.ts:362, src/render/hammerRenderer.ts, src/ui/text.ts:87, src/ui/sheetUpgrade.ts
Fix: Give each system its own visible job. The skin is the shape. The special hammer is an element (blue magnet arcs, ember sparks, star trail) drawn over any skin. Power is force: every 10 levels a bigger crack flash, more shards, deeper sound and one more glowing band on the haft, on any skin, with no end at 40. The card then promises 'Lv 20: Heavier hit', which the player really sees and hears.

## [4] As drafted, Radiant rows cannot be finished
The draft uses one chance for every crystal (Good 1 in 120, Perfect 1 in 60, Jackpot 1 in 30). The crystal's own rarity multiplies on top, so nearly all Radiants are repeats of the two Commons and the last slot is out of reach. A visible '5/6' that never fills makes people quit a collection.
Evidence: For an average aim at Fortune 12 the draft gives about 1 Radiant in 52 cracks, or 12 an hour. A Radiant Mythic is then about 1 in 8,000 cracks, roughly 13 hours in one place at the simulated 647 cracks an hour. The 200-crack guarantee does not help, because it also lands on a Common.
Files: docs/DESIGN_V7.md 5.7, src/game/engine.ts collect() and finalImpact()
Fix: Scale the chance by rarity. On a Perfect: Common 1 in 120, Rare 1 in 40, Epic 1 in 12, Mythic 1 in 3. Jackpot doubles it, Good halves it. That is 1 to 3 finds of each crystal an hour and a full row in about 1 to 1.5 h per place. Spend the guarantee on a crystal still missing its Radiant. A full row should gild that place on the Map and stage and give +10% coins, like the shelf.

## [4] Going back to an old place costs 60 to 99% of income, which kills every collection feature
Each place pays 2 to 3 times the one before. Hunting missing Radiants, Titan ranks, five-star places or the wanted crystal in an old place therefore means earning a fraction of normal. Twelve places, Titans and Radiants all depend on players going back.
Evidence: Base values 10, 30, 80, 200, 500, 1500, 4000, 10000: Riverbank pays 1/1000 of Meteor Crater at the same upgrades. In the sim, places 1 to 5 end at 138, 409, 493, 576 and 765 cracks, so the fifth star (800) is never reached there. The daily wanted crystal is drawn from any open place, so it often sends the player to a poor one.
Files: src/data/catalog.ts baseValue, src/game/balance.ts crackValue, src/vault/model.ts wantedId
Fix: Add 'Local expert': an old place pays at least 40% of your best place's base value, plus 15% for each place star after the first, so a five-star place pays in full. Show it on the Map card as 'Pays 85% of your best place'. Farming old places is then a choice instead of a penalty, and mastery stars finally matter.

## [4] Titans as drafted wake too early, finish too fast and pay too little
All three medals come from one fight that wakes at 25 cracks. A decent player can take gold a few minutes after a place opens, so the feature adds nothing to the long gaps between places. Rewards of 5 x tier gems and +1% coins a medal are smaller than one Power upgrade (+3%). The verb also repeats the first dig boss: 'Hit the glowing spot: triple damage'.
Evidence: Draft 5.6. Sim times after a place opens: 2 stars at about 2 to 4 min, 3 stars at about 9 to 10 min, 4 stars at about 26 min. Next place 40 to 160 min after opening. Dig boss 1, The Drifter, is in src/dig/data.ts.
Files: docs/DESIGN_V7.md 5.6, src/titan/types.ts, src/dig/data.ts BOSSES
Fix: Three ranks, each its own fight: rank I at 2 stars, rank II at 3 stars, rank III at 4 stars, with faster rings and one new trick per rank (fake spot, hold and release, paired taps). Pay in things players feel: I = 3 keys and a chest, II = +5% coins for good, III = the place's trophy and 10% off the next place. Losing keeps damage-based coins. Offer the fight through the objective bar, never as a pop-up, and never make it a gate to the next place. Turn the Drifter's glowing spot into something else.

## [4] The best hammers are free by minute 6; the gem shop and the road's hammers are worse
The Drill (free, first dig boss) gives +30% coins before the Magnet (level 10's headline prize or 250 gems) gives +25%. Ember is free at floor 10 with +40%. Starfall is free at floor 15 with +70% and beats the 5,500-gem Cosmic Breaker (+50% and a 20% wider Perfect zone). Lucky Gavel at 3,000 gems is worth about +7% coins. Saving gems for eight hours buys a downgrade. The Level Road's big hammers are also usually already bought when reached.
Evidence: src/game/balance.ts:370 HAMMER_COINS. Sim: Drill 5.7 min, Magnet 11.5 min, Ember 43 min, Starfall 4.1 h, Cosmic 8.5 h. Road: Guard bought at 40 min but due at level 20 (2.8 h); Prism 3.6 h against level 30 (6.2 h); Lucky 6.2 h against level 35 (8.5 h); Cosmic 8.5 h against level 40 (11.1 h). sheetRoad.ts tiles() draws the hammer without checking whether it is owned.
Files: src/game/balance.ts:370, src/data/rewards.ts:36-66, src/ui/sheetRoad.ts tiles()
Fix: Drop the coin race. Every hammer gets the same +25% to +50% band by price, and one rule that changes play: Magnet pulls 1 extra crystal every 10th crack, Lucky turns every 8th rock into a sure Rare, Prism makes a Jackpot chain into the next rock, Cosmic makes Megas hit twice, Drill opens a chest every 50 cracks, Starfall calls a golden shower in Fever. On the road replace the four shop hammers with road-only skins at levels 10, 20, 30 and 40.

## [4] The expedition pass as drafted stops after about 15 minutes a day
Pass progress comes only from three daily and three weekly quests. This player plays in long sessions. After the dailies the pass is frozen until tomorrow, so it does nothing for one more round. The first skin sits at level 10, about a week away. It is also yet another list of quests beside the Goals screen, whose section is already titled 'Quests'.
Evidence: Draft 5.10: 90 xp a day against 100 xp a level, about 1,080 xp in the first week against 1,000 for the first skin. f-goals.png shows the 'Quests' heading. Sim: 25 to 35 goals claimed in a typical hour.
Files: docs/DESIGN_V7.md 5.10, src/ui/sheetGoals.ts, src/data/rewards.ts goalFor
Fix: Feed the pass from normal play: every claimed goal 8 xp, a Titan rank 60, a dig boss 10, a full Radiant row 80. Dailies stay as a 3x bonus. That is about 2 to 3 levels an hour plus roughly 1 a day. Put the first skin at level 3, the next at 12 and the last at 30, then 1 key per extra level. Show it as a bar on top of the Goals screen, not as a sixth dock button, and call the daily ones 'Today'.

## [4] The stage creature will steal swings and break streaks
Any tap on the stage canvas that is not on a secret is a swing. A 56 px moving target that appears only while the needle sweeps asks for a second tap at the worst moment. A near miss fires the hammer at a random needle position and can lose the streak. 'Only while IDLE' also means it must vanish or freeze mid-walk, because a rock breaks about every 4 seconds and the walk takes 6. The prize (5 cracks of coins) is under 30 seconds of play.
Evidence: src/main.ts:94-101 (pointerdown: secret, else engine.tap()). Draft 5.9. The buddy and hammer already stand at the front lip of the bench in a-main.png and tour/mid/01-main.png. The existing cat pays 1 gem at most every 5 min (balance.ts CAT_GEMS, CAT_COOLDOWN).
Files: src/main.ts:94, docs/DESIGN_V7.md 5.9, src/game/balance.ts CAT_*
Fix: Make the whole band it crosses (full width, about 72 px high) dead to swings while it is on stage. Let it keep moving through breaks, 8 s per crossing, every 2.5 to 4 min, never during a Volatile rock, Mega, offer or tutorial. It should visibly carry its prize: 60% 15 cracks of coins, 20% 2x coins for 10 cracks, 15% a key, 5% a golden cart worth a chest. Fold the cat into it.

## [4] Too many reward tracks, and every new feature adds another badge
Already running: Level Road, three goals, chest meter, daily gift, wanted crystal, vault keys, dust, lanterns, shelves, place stars, hammer mastery, crystal stars, skill points, Star Shards. The plan adds Titan medals, Radiants, a pass with two quest lists and a creature. When everything glows nothing is a goal, and this player dislikes confusion.
Evidence: a-main.png (level 5) shows a red '!' on the level badge, a claim bar, a chest meter, '2' on Deep Dig, '3' on the Vault and '4' on Skills. tour/mid/01-main.png adds '!' on Hammers and '13' on Skills. objective.ts urgent() knows nothing about Titans, the vault, digs or a pass.
Files: src/ui/objective.ts:90-108, src/ui/hud.ts:545-575, src/ui/dock.ts
Fix: Use one attention channel. The objective bar shows the single best next thing, in this order: place unlockable, Titan awake, goal done, level prize, chest, 5+ keys waiting. At most two red badges on screen at once; the rest become a quiet gold dot. Merge crystal stars into Radiants (first find, then Radiant) and hammer mastery into skin stars. Unlock new systems one at a time: Titans at place 2, Radiants when the first shelf fills, the pass at level 8.

## [3] The hourly steps are dull numbers
After the first hour a player buys 4 to 10 upgrades an hour, each worth about 3%, falling to 1.6% at Power 60. Skill ranks are too small to notice. A crystal star is worth +0.1% coins and says so on screen. None of these make anyone want the next one.
Evidence: tour/mid/01-main.png: Power 27, 2,330 to 2,400 (+3%) for 63K. d-skills.png: 'Perfect zone 4% wider', which is about 0.35% of the bar each side. e-crystals.png: '2 more finds to the silver star (+0.1% coins)'. Upgrades per hour in the sim: 59, 15, 7, 10, 4, 10, 5, 1, 8, 8, 0, 12.
Files: src/game/balance.ts POWER_STEP, SKILL steps, CRYSTAL_STAR_BONUS; src/data/skills.ts
Fix: Fewer, bigger, visible steps. Power: a x1.5 surge every 5th level instead of x1.25 every 10th, with the plain steps lowered to keep pace. Skills: double the ranks' size and give rank 3 and rank 5 a rule. Steady Hand 5: the needle slows as it nears the core. Heavy Blow 5: every 10th Perfect is a Jackpot. Combo Master 3: one Good hit no longer breaks a streak. Keen Eye 5: a golden rock is guaranteed every 60. Print the rule, never '+0.1%'.

## [3] Goals stop growing after about 35 minutes and repeat the same 12 lines for ever
The goal list is a fixed cycle of 12 whose targets grow for three laps and then freeze. The main 'what do I do next' line therefore reads 'Land 40 Perfect hits', 'Crack 80 geodes' for the rest of the game, for 4 to 7 gems each.
Evidence: src/data/rewards.ts CYCLE and goalFor (Math.min(3, lap)); the cap is reached at goal 39. Sim: 37 goals claimed by 30 min, 56 by 1 h.
Files: src/data/rewards.ts CYCLE, goalFor
Fix: Use three different slots: a quick one (1 to 2 min), a skill one ('3 Jackpots in one Gold Fever', 'a Volatile Perfect', 'a x8 streak on a Mega') and a journey one tied to the place, Titan or dig ('Beat the Basalt Titan, rank II'). Finishing all three gives a goal chest that upgrades on a visible bronze, silver, gold run of 3. That chain is the cheapest way to earn one more round.

## [3] Gems have nothing to buy after the last hammer
Gems are the payout of goals, Jackpots, studded rocks, digs, chests, milestones and the coming Titan medals. Once the six hammers are owned at about 8.5 h, the only use left is a 100-gem skill reset. Level 40's headline prize then turns into 5,500 useless gems.
Evidence: All five 12-hour runs ended with 8,700 to 8,900 gems unspent. The road pays an owned hammer as its gem price (engine.ts grant(), case 'hammer').
Files: src/data/catalog.ts HAMMERS, src/game/engine.ts grant()
Fix: Add steady wants for gems: skin stars above 3 (150 to 600 gems), a stage trophy stand and bench trims (300 to 2,000), choosing tomorrow's wanted crystal (50), and a lantern refill once a day (40). Do not sell coins, power or keys directly. Pay medals and the creature in keys, chests or boosts, not gems.

## [3] The Deep Dig shows the same boss almost every time and earns more than cracking
The boss is tied to depth, so floor 5 is always The Drifter. The simulated player, who banks sensibly, meets it in 93% of boss fights. The dig also pays more than half of all coins, so new stage features compete with a side mode for the player's best minutes.
Evidence: 165 of 177 boss wins in 12 h were on floor 5, 10 on floor 10 and 2 on floor 15 (out12.txt; a bot, so real players may go deeper). The dig's share of coins by hour: 39, 58, 52, 61, 60, 59, 52, 58, 58, 62, 57, 54%. src/dig/data.ts:88 bossFor.
Files: src/dig/data.ts:88 bossFor, DIG_PAY; src/ui/objective.ts:102, src/ui/hud.ts:555
Fix: Rotate the first boss by run (Drifter, Iron Shell, Tremor, Star Eye) and give each place's mine its own colour and one special block. Lower DIG_PAY from 6.8 to about 4.5 and move the difference into Mega, golden and Titan payouts on the main stage, so the dig is about 40%. While adding places, also replace the hard-coded [1..8] lists in objective.ts:102 and hud.ts:555, or full shelves in places 9 to 12 will never be announced.

## Idea: 1. Twelve places with their own stage scenery (biggest win)
Why: It is the only candidate that changes the picture the player stares at for hours, and the place unlock is the strongest pull in the game. It only works if places keep coming: about one an hour, 12 by hour 10 to 15.
How: Ship the scenery for places 1 to 4 first, because this player sees them this week. Reprice the ladder as in the first finding. Give each place one rule of its own on the bench, not only a picture: Frozen Cavern's needle slides, Magma Rift's Fever burns longer, Storm Spire's Megas chain. Make the unlock a 3-second journey. Conflict: the Level Road's 'New room' prizes at levels 4, 8, 13, 19 and 25 lose their meaning once the walls belong to the place, so relabel them as bench upgrades and show the bench in the tile.

## Idea: 2. Titans, placed in the middle of the gaps
Why: The stage has no big moment between place unlocks, and a skill fight suits a player who wants to play actively. Rank II at 100 cracks and rank III at 300 land about 10 and 26 min after a place opens, where the droughts are.
How: Three separate ranks with faster rings and one new trick each, 35 to 45 s long, a free retry, and part pay for a loss. Before the fight, show the Titan asleep on the horizon of the stage with a small 'wakes in 14 cracks' meter: that counter is the one-more-round hook. Keep it apart from the dig bosses by verb (rings here, digging there). Never block a place unlock behind it.

## Idea: 3. Radiant crystals
Why: It doubles the collection for little art and gives every ordinary crack a chance of a surprise. Today a place's shelf is full about 10 to 30 min after it opens, and new crystals then stop until the next place.
How: Use the rarity-scaled odds in the Radiant finding so a row takes 1 to 1.5 h, with the guarantee aimed at a missing one. Ship it together with 'Local expert' pay for old places. Do not add another shell marker, since rocks already carry rarity, gold, Mega and four traits. Let it show at the break: a half-second hush, a white-gold flash, then the shining crystal. Avoid a violet rainbow. A Radiant should not also trigger the Sell or Re-cut choice.

## Idea: 4. Thirty hammer skins, with stars for duplicates
Why: The vault is the best reward screen in the game, yet 98% of keys over 12 hours were duplicates. More skins alone last about 2.5 hours; duplicates that visibly improve a skin last for weeks.
How: Put about 20 in the vault and keep 10 as prizes with a story: road levels 10, 20, 30 and 40, pass levels 3, 12 and 30, all Titans beaten, six full Radiant rows, dig floor 20. Give each Epic and above its own impact, trail and sound, because a still picture of a hammer is not a chase item. Show the silhouettes of the exclusive ones with how to earn each. Let special hammers and Power show as effects on any skin.

## Idea: 5. Expedition Pass inside the Goals screen
Why: It is a reason to come back tomorrow, which the game lacks: the daily gift is a 7-day loop with 10 gems on day 2, and nothing else changes overnight. As a separate quest system it would be the fourth list of chores.
How: One screen: the pass bar on top, three goals, three 'Today' quests, and the daily gift folded in as a free pass step. Normal goals feed it so long sessions count. First skin within the first hour or so. Unclaimed prizes pay out by themselves at season end, as drafted. Unlock it at level 8, not in the first ten minutes, and drop weekly quests from the first version.

## Idea: 6. Stage creature yes, small; achievements screen no
Why: A creature every few minutes is a cheap surprise that rewards watching the stage, but only with a safe tap band and a prize worth reaching for. A separate achievements screen adds another badge and list where Titans, Radiants, stars and the pass already say 'done'. I agree with the draft's cut.
How: Creature: follow the swing-stealing finding. If wave 2 runs late, cut this first. Instead of achievements, add 12 hidden 'Feats' to the existing Goals screen, revealed only when earned (10 Perfects in a row, three Jackpots in one Fever, a Mythic Mega). Each gives a title shown under the level badge or a bench trophy, and no gems.

# audit:first20

The first four minutes are overstuffed and the next forty-five are nearly empty. About 18 systems switch on by minute 4. Then a normal player sits at place 2 from about minute 9 to minute 50 (simulated), having found 5 of its 6 crystals in the first minute there. That is exactly where this player is now (level 5, place 2). The wow is a film you watch, not something you do: the first rock you crack is a grey Common, and the first Rare is often introduced under a dark tutorial overlay. The tutorial never teaches the most satisfying tap in the game, Claim: it dims that button while a finished goal sits there waiting. Timings come from running the real engine in a simulator. I could not judge frame rate, because the test machine was overloaded.

## [5] Place 2 to place 3 takes about 40 minutes with almost nothing new to find
This is the biggest reason to quit, and the player is in the middle of it. Place 2 opens at about 9 minutes and place 3 at about 50 (31 for a very accurate player), which is roughly 900 cracks of the same basalt rock. In the logged run 5 of the 6 Basalt crystals were found within 56 seconds of arriving. The next new crystal came about 23 minutes later, and place 3 about 26 minutes after that. The price jumps from 60K to 3.5M (58x), while later steps are 4x to 12x. The Map shows '3.45M to go' with a 1% bar, which reads as 'never'.
Evidence: Repo simulator tests/pacing.ts, aim 0.11: tierAt 2 = 8.7 and 9.7 min, 3 = 49.9 and 52.7 min; aim 0.06: 7.8 and 31.1 min. My event log s90.txt (deep digs ignored): unlock-tier 2 at 11:31, five new crystals by 12:27, next new crystal at 35:41, tier 3 at 62:01. Map picture ret/01-map.png. Costs at src/data/catalog.ts:26 and :37.
Files: src/data/catalog.ts, src/game/balance.ts, tests/pacing.test.ts, src/ui/sheetMap.ts
Fix: Bring place 3 to about 22 to 25 minutes: cut its cost to roughly 600K to 900K and re-smooth places 4 to 8. Move the pacing test bounds to match (it currently expects place 4 after minute 45). Split each place into 3 or 4 named stops along the road, one about every 5 minutes. Each stop changes the rock look and background light and adds one new crystal variant plus a mini-boss rock, so the map bar moves visibly.

## [5] The first rock you crack is a grey Common, right after a film full of rainbow crystals
The film shows a huge glowing rainbow geode and a golden hammer, and the smith raises the hammer for you. After PLAY you get a mossy grey pebble with a 'COMMON Chalk Quartz' ribbon and +33 or +10. The first three tutorial rocks are forced to be Common. About 11 seconds of film plus two taps pass before the first swing, and the best break in the opening is not the player's. The title geode never appears in play.
Evidence: intro.png (film-07700 to play-03500) against tut/00-boot.png and tut/03-step.png. src/game/engine.ts:627-628 forces COMMON until lessonRock >= TUTORIAL_RARE_ROCK (4). BEAT table at src/intro/cinematic.ts:25-30: impact 7.5s, menu at 9.6s.
Files: src/game/engine.ts, src/intro/intro.ts, src/intro/cinematic.ts, src/tutorial/tutorial.ts, src/game/balance.ts
Fix: Make the film's geode rock number 1. Stop the film with the hammer raised at about 6.5s and let the player's own tap land the blow: a huge easy green zone, 3 hits, each splitting more light. The logo climbs out of that break. The heart crystal goes on the shelf as '1 of 48' with a jackpot coin shower. Then start plain rocks, with the first Rare on rock 3.

## [4] The first Rare geode is shown and cracked in the dark for average players
The guaranteed Rare is tied to rock 4, but the lesson about Rares is tied to a tutorial step. A player who hits Good rather than Perfect needs 3 rocks to afford Power, so rock 4 lands on the 'Build a streak' step. That step lights only the meter, CRACK and the streak badge. The 'RARE!' banner, the glowing blue shell and the break all play under the dark overlay. The 'Blue seams mean Rare' lesson then appears on the next rock.
Evidence: z.png right panel and tutb/10-step.png, 11-crack4.png: 'RARE!' dimmed while the card says 'Build a streak'. tutorial.ts STREAK scene holes = meter, crack, badge only. TUTORIAL_RARE_ROCK = 4 in balance.ts.
Files: src/tutorial/tutorial.ts, src/game/engine.ts
Fix: Force the Rare only when tutorial step === RARITY, not by rock count. Never dim the rock during any step that asks for a strike: always include the full stage as a lit area. Drop the dimming during SWINGING and SPLITTING.

## [4] Claim is never taught, and the last lesson dims it while a prize waits
The final step says 'This bar always shows your next goal', but the bar at that moment says 'GOAL DONE! Crack 5 geodes 350' with a gold Claim button beside it. The finger taps the text, the spotlight cuts off just before Claim, and Claim is darkened. The card's own button says 'Start cracking', so the player is told to leave the reward behind. In my run a finished goal sat unclaimed from crack 3 through crack 8, with 350 coins and 5 gems waiting.
Evidence: z.png middle panel, tutb/17-step.png. The log shows 'GOAL DONE!' from 49s to 95s across steps 2, 3, 5 and 99. tutorial.ts GOALS scene uses holeOn('goal-pill') and ignores goal-bar-claim. A 'goal' tip exists but waits for 6 more cracks (TIP_CRACKS = 6).
Files: src/tutorial/tutorial.ts, src/ui/objective.ts
Fix: Make the last step an action: light the pill and Claim together, point the finger at Claim, text 'Goal done! Tap Claim', no Next button. Advance when the coins fly into the wallet. Give 'Crack 5 geodes' as the only first goal so it always finishes there, and make its coins exactly cover Power level 3.

## [4] The tutorial darkens the reward it is teaching you to earn
The moment the third break pays enough for Power, the 'tap POWER' spotlight appears while the geode is still splitting. The crystal, PERFECT!, +33 and the flying coins all go under the black overlay. The player's first good payout is hidden by a card about spending it.
Evidence: tut/06-crack3.png and tut/07-step.png: Pebble Agate and '+33' at about 25% brightness with phase SPLITTING. In stepScene the UPGRADE branch returns the 'buy' scene without checking the ready flag.
Files: src/tutorial/tutorial.ts
Fix: Return 'wait' in the UPGRADE step until phase is IDLE and the coins have landed. Then dim, and let the POWER button bounce once as the coin count reaches 60.

## [4] About 18 systems arrive by minute 4, then almost none until place 3
On the very first frame a new player sees 5 menu tabs, 3 upgrade cards with bars and '?' buttons, a chest counter, a flame counter on CRACK, a gem '+' button, settings and a place plate. By about 3:30 they also get streaks, Rares, goals, Vault with 6 keys, a locked Deep Dig, Mega, gem-studded rocks, Fever, skill points, level road, buddy, daily gift and chest. After Basalt, the next new mechanic is the volatile rock at place 3. This is confusing first and dull after.
Evidence: tutb/00-boot.png and tutb/20-crack8.png. Simulated first times in minutes: mega 0.5, skill 0.7, studded 0.9, fever 1.2, buddy 2.6 to 3.1, chest 3.3 to 3.6. TRAIT_PLACE in balance.ts: volatile 3, armored 4, twin 5. Dig button shows at tutorial end though it opens at 40 cracks.
Files: src/ui/dock.ts, src/ui/hud.ts, src/dig/uiEntry.ts, src/vault/uiEntry.ts, src/game/balance.ts
Fix: Reveal the interface piece by piece, each with a 1-second slot-in and sound. Start: CRACK and Power only. After rock 6: goals and Crystals. Level 2: Skills. 25 cracks: Fortune. Level 3: Buddy. 40 cracks: Deep Dig. 60 cracks: chest. 5 minutes: Vault and Hammers. Before place 2: Map. Then bring volatile rocks into place 2 and spread one new rock type or event about every 5 minutes up to minute 40. Existing saves keep everything open.

## [4] The collection hook promised on the title screen is never paid off
The title says 'Collect 48 crystals', but the tutorial never mentions collecting. The first find ever shows only 'COMMON Chalk Quartz', with no NEW mark, no 1/48 and no flight to the shelf. The Crystals tab just gains a red '!' nobody explains, and it stays through the whole tutorial. Outside the lesson a new Common or Rare is a small note pushed onto the place plate while the next rock is already dropping.
Evidence: tut/03-step.png (no NEW mark; '!' on Crystals), rew/02-levelup-card.png ('NEW RARE CRYSTAL Honey Calcite' chip over the falling Mega rock). fxCelebrations.ts:376-377 and :383 skip any first find that is not Epic, Mythic or Golden.
Files: src/render/fxCelebrations.ts, src/render/fxReveal.ts, src/ui/hud.ts, src/tutorial/tutorial.ts
Fix: On every first find: a gold NEW! stamp on the name ribbon and '3 / 48' beside it. The crystal shrinks and flies into the Crystals tab, which pops and fills one of six pips. It takes about 0.7s, needs no tap and opens no pop-up. Add one tutorial line on rock 1: 'New crystal! Find all 6 for +10% coins'.

## [4] Level-ups barely register
Levels 2, 3 and 4 are the first progress milestones, at about 0:40, 2:20 and 5:10, yet they get only a small burst on the badge and a changed goal bar. The full celebration is kept for rank levels, so the first is level 5 at 8 to 10 minutes. The new skill point becomes a red number on Skills: my level 5 test save shows '4' unspent with nothing pointing out what they buy. The prize has to be claimed separately.
Evidence: celebrate.ts:1107 returns early for any level that is not a rank level. hud.ts 'level-up' case only does icoToast, pop and burst. ret/00-main.png shows the '4' badge. Level times from tests/pacing.ts.
Files: src/ui/celebrate.ts, src/ui/hud.ts, src/render/fxBanner.ts
Fix: Add an in-stage level-up that covers nothing you tap, about 1.2s between rocks. A gold LEVEL 3 banner sweeps the band above the rock, a light column hits the bench, the badge fills and flips, and the prize icon flies into a Claim chip on the goal bar. Straight after, Skills glows with the exact line '1 point: Steady Hand, wider green'.

## [4] The tutorial spotlight looks cheap: rings slice through the hammer, the sign and the meter
This is the first thing the player sees after PLAY. A thin yellow circle around the rock cuts the hammer in half (head lit, handle dark), slices the Riverbank sign and crosses the meter, whose own ring overlaps it. The CRACK ring runs off both screen edges. The hand points at the '0/20' flame counter, not at the word CRACK. The card covers the middle of the upgrade cards and leaves scraps showing, such as '11%' and '00'.
Evidence: tutb/01-step.png and z.png right panel. tutorial.ts: geodeHole is 1.22x the rock radius, holeOn('crack-btn', 7), pointCrack aims at 0.79 of the width.
Files: src/tutorial/tutorial.ts, src/tutorial/spotlight.ts, src/tutorial/tutorial.css
Fix: Use one soft-edged lit area for the whole stage plus meter, with no outline. Put a single glow on the target button, kept 6px inside the screen. Point the hand at the centre of CRACK. Fade the three upgrade cards out completely until step 2, so the coach card sits on clean wood.

## [4] Aiming gets easier over time, never harder
The game has one skill, and Power widens the green zone with every level (from 7.5% to 15% either side). The needle speeds up only about 3% per place. A simulated average player misses 2% to 3% of cracks in the first 20 minutes and about 1% by 100 minutes, when about 85% of hits are Perfect or better. A miss still opens the geode, shows the crystal and pays half. Around minute 10 the player is tapping on autopilot.
Evidence: sim.cjs, 20 min, aim 0.13: 10 misses in 430 hits, 303 Perfect or Jackpot. s90.txt, 100 min: 26 misses in 2221 hits, 1876 Perfect or Jackpot. ret/07-crack2.png: MISS with the geode open. balance.ts perfectHalf, needleSpeed, GRADE_MULT.MISS = 0.5.
Files: src/game/balance.ts, src/game/timingBar.ts, src/game/engine.ts, src/data/traits.ts
Fix: Make streaks raise the stakes: from x5 the needle speeds up 5% a step and the pay rises past the current x2 cap, up to x5 at a 15 streak, so the player rides the edge. Give some rocks their own pattern from place 2: a moving green zone, two small zones, a needle that pauses, or hold-and-release. On a miss the hammer clangs off, the rock survives with one crack in it, and the player swings again.

## [3] Three big moments collide around minute 3
For a new player the daily gift is held until 180 seconds, and the Vault card cannot show until the daily gift has gone. Level 3 lands at about 2:20 and the first chest at about 3:30. So a full-screen gift, a Vault card and a full-screen chest arrive back to back after minutes of quiet. Meanwhile the VAULT button shows '6' keys from crack 7 with no explanation. A returning player can also meet the daily gift and then the Vault card before a single crack.
Evidence: hud.ts:54 NEWCOMER_SECONDS = 180, hud.ts:593-596, and hud.ts:631 where the Vault card needs !dailyPending. early.png: daily gift, then Vault card, 0 cracks between. tutb/20-crack8.png: Vault with 6 keys.
Files: src/ui/hud.ts, src/vault/uiEntry.ts
Fix: Never auto-open either on a first day: let the goal bar offer 'Daily gift: Open'. Give the Vault its own beat at about minute 5, after the first Mega, as a glowing door that slides in and a single 'Use your first key' tap. Guarantee that first key a Rare or better hammer skin. Keep at least 90 seconds of play between any two full-screen moments.

## [3] Returning players sit through the film's second half on every launch
Each visit needs TAP TO BEGIN, then about 4 seconds of the same film or a skip tap, then PLAY, then often the daily gift. That is three or four taps before the first swing. The title says only 'Continue: Lv 5' and coins, with nothing about what is close or waiting.
Evidence: intro.ts: RETURN_FROM = 5.38 and the menu at BEAT.ui 9.6. The is-gate class is added whenever audio is not already running. early.png shows the daily gift at boot.
Files: src/intro/intro.ts, src/intro/cinematic.ts
Fix: For a returning player open straight on the living title with PLAY visible, and let that one tap also start the audio. Show the full film only on the first launch and from Settings. Under PLAY show the nearest prize, for example '12 cracks to your chest' or 'Daily gift ready'.

## [3] The first hammer evolution, a key reward, is drawn in flat placeholder style
Reaching Power 10 at about 3 minutes plays a forging scene. The anvil is a flat grey shape with a black outline on a brown box, the hot metal is an orange rounded rectangle and then a blob silhouette, and the striking hammer is cut off by the right edge. It then swaps to a richly rendered hammer, so the build-up looks unfinished beside the rest of the game.
Evidence: z.png top right, rew/05-evolve-a.png, 06-evolve-b.png and 08-chest-ready.png. forge.ts:217-218 draws the anvil as canvas shapes.
Files: src/ui/forge.ts
Fix: Replace the anvil, ingot and forge hammer with rendered art in the same style as the chest and gift scenes, and keep the striking hammer fully in frame. Use the real new hammer sprite as the glowing shape (white-hot tint fading to true colours). On the result card add the gain in large type: 'Coins per crack 29 to 39'.

## [2] The lesson character is not the hero of the film
The film stars a teal robot smith with goggles who finds the geode and stands on the title screen. When play starts he disappears. A different orange cog creature with no name gives the lessons and stands by the rock. The Buddy card says 'Meet Pip', but this same face has already been talking to you since second one. The player never builds a bond with either.
Evidence: intro.png film-07700 and play-03500 against tutb/01-step.png and ret/00-main.png. Buddy card 'Not hired / Meet Pip' in tut/06-crack3.png.
Files: src/tutorial/spotlight.ts, src/intro/cinematic.ts, src/data/rewards.ts
Fix: Make the smith the coach, with a name and three faces (pointing, cheering, wincing) that react to Perfect and Miss. Keep Pip unseen until the player hires him, shown as a silhouette with '?' on the Buddy card, so his arrival at level 3 is a real reveal.

## [2] 'Claimed' mark on the Level Road is unreadable
A claimed level shows a hard-edged brown rectangle with dark green 'Claimed' text on it, which looks like a rendering fault beside the polished tiles. It sits on the current level's card, the first thing you see when you open the road.
Evidence: z.png top left, a crop of ret/04-road.png at level 5. Built at sheetRoad.ts:179 as rd-state is-done.
Files: src/ui/sheetRoad.ts, src/ui/road.css
Fix: Remove the brown box. Use a round green wax-seal tick with cream 'Claimed' text on a dark pill, and dim the claimed prize tile to about 60%.

## Idea: A Boss Geode every 5 minutes
Why: The first 50 minutes have only one new place to look forward to. A regular, visible showdown gives the player a reason to stay for 'just one more'.
How: Put a bar above the rock counting to a giant named geode every 60 cracks. It has 5 weak points hit in rhythm within 20 seconds, a crowd of critters watching and its own music. Winning gives a trophy crystal on the bench and a chest. Losing leaves its cracks in place for the next try.

## Idea: Always show the next three unlocks
Why: At place 2 the only big target on screen is '3.45M to go'. Near targets pull harder than far ones.
How: Add a slim strip to the goal bar area that rotates between the closest things, sorted by cracks left: 'Level 6: 8 cracks', 'Brass hammer: 2 Power levels', 'New crystal here: 1 in 9'. Tapping one opens it. When any is within 3 cracks it glows and ticks up in pitch.

## Idea: Tease the prize inside the rock
Why: Every rock currently opens the same way, and the shell colour already gives away the rarity. A little doubt makes each tap exciting.
How: One plain-looking rock in 15 rattles and glows through a hairline crack. The first hit upgrades it live, grey to blue to violet to gold, with a rising note and a pause before the last step. Guarantee the first upgrade chain within the first 2 minutes.

## Idea: A workshop that visibly grows from minute 1
Why: The room next changes at level 4, about 5 minutes in, so early coins buy only numbers.
How: Tie small objects to early milestones: a lamp at level 2, a shelf holding your real found crystals at 5 finds, a rug at the first chest, a cat bed at crack 50. Each drops in with a bounce, stays forever and reacts when tapped.

## Idea: A first-day journey with a big skin at the end
Why: A new player needs one clear promise for the first session. The goals now are small and unconnected, worth 2 to 5 gems.
How: Seven illustrated steps in a single strip (crack 5, reach a x3 streak, open a chest, hire Pip, win a re-cut, clear a dig floor, reach Basalt). They lead to an animated hammer skin shown from the start as a glowing silhouette. Tune it to finish at about minute 15.

## Idea: Session closer and comeback hook
Why: The player quits at a random point with nothing pulling them back, and there is no idle income by design.
How: When the player opens Settings or returns to the title, show 'Next time': the closest chest, the Wanted crystal and tomorrow's gift. On return, the first rock of the day is a guaranteed glowing one that must be cracked by hand, so coming back means playing, not collecting.

# audit:perf

The canvas renderer is not the main problem. An idle frame is about 52 drawImage calls and 3.0 MP, or 3.4x the canvas area. Frames are lost to work around it: sound synthesis on the main thread, 38 endless CSS animations spread over 77 layers, and art that is baked or decoded at the moment of the break. The auto-quality ratchet then sees that start-up jank and drops the picture from dpr 1.75 to 1.25 for the rest of the session, so the player can end up with a permanently softer game. All timings come from headless Chromium on a shared CPU with software compositing, with load around 24 during most runs. Read them as ratios and causes, not iPhone milliseconds. The WebKit points are reasoned from the code, because no WebKit build was available here.

## [5] Sound effects are synthesised on the main thread during the first seconds of play
At start-up a queue mixes the sound cues and instruments in JavaScript between frames. Each slice stops at 8 ms, but a job cannot be split, and several jobs are far longer than a frame. This lands exactly while the player takes their first swings. On an older iPhone each long job is a visible stutter in the needle, which is a timing game's core.
Evidence: A 16 s profile after one swing showed 2,845 ms inside step (renderCue 1,885 ms, renderInstrument 1,153 ms), with more than 60 separate audio slices of 16 ms or more; the largest were 140, 128 and 123 ms (contended CPU). The same functions timed alone in Node by CPU time: all 173 cues 611 ms, instruments 222 ms, 15 cues over 8 ms (catPurr 72, introDusk 51, lampClink 35, hammerEvolve 28, unlockTier 24, chestOpen 24). Cues that ship as recorded takes are skipped in the browser, so the 611 ms is an upper bound. The rendered samples total 27.6 MB.
Files: src/audio/sound.ts:470-510 (prewarm, step at 497), src/audio/cues.ts:1388, src/audio/instruments.ts:168
Fix: Best: bake the remaining synthesised cues and layer instruments to mp3 at build time and ship them in audio/ like the recorded takes. That removes the work entirely. Alternative: move renderCue and renderInstrument into a Web Worker built from a Blob URL and transfer the Float32Array buffers back. Until then, run one job per setTimeout, only when the phase is IDLE and at least 1.5 s after the last tap, and leave catPurr, introDusk and lampClink until they are first needed.

## [5] The quality ratchet blurs the game for the whole session because of start-up jank
quality.ts only steps down, after one window of 60 frames with more than 25% late, and it starts judging after 90 frames (1.5 s). Audio synthesis, first image decodes and room baking run well past that, so a capable phone is judged on start-up work. It then falls to dpr 1.5 and 1.25 with lean effects and never comes back. On a dpr 3 screen, 1.25 is 42% of native resolution per side, next to a DOM HUD that is fully sharp.
Evidence: q.cjs: the canvas started at 683x1304 (dpr 1.75) and was 488x931 (dpr 1.25) after four taps, then stayed there. /tmp/claude-0/s/834942362517/scratchpad/v7/audit/perf/lean_crop.png shows soft rock, wall and bench beside a crisp name plate. This machine really is slow, so the drop itself is expected here; the fault is that it can never recover.
Files: src/render/quality.ts:18-61, src/main.ts:156-165
Fix: Do not sample until the audio queue is empty and preloadSprites has resolved, with a floor of about 10 s of play. Need two bad windows out of three before stepping down. Allow one step back up after about 20 s with under 5% late frames, applied at a place change or when a sheet closes so the resize is hidden. Turn on lean effects first and lower resolution second. Never go below 1.5 on a dpr 3 phone. Save the settled level so the next session starts correctly.

## [5] 38 endless CSS animations run while the player waits, across 77 layers
With three affordable upgrades, a level reward and the Vault and Dig buttons showing, the HUD animates constantly: crest spin, crest bob, glints, breathing glow and shine on each card, five nav icons, coin and gem turns, plus the CRACK sweep, glints, text and icon. In WebKit each transform or opacity animation is its own composited layer and forces overlapping neighbours onto layers too. Spins with a mask-image and glints with a clip-path each need an offscreen pass every frame. It also reads as noise, because everything asks for attention at once.
Evidence: document.getAnimations() returned 38 at idle on the early save. LayerTree: 77 layers, 67 with content, 20.2 MP at dpr 3, or 81 MB of backing against a 2.6 MP screen. Frame rate at idle, same page: 3.9 and 5.2 fps with loops on, 14.0 and 32.7 fps with loops off (software compositor, so the ratio is inflated against a GPU). Switching off only the shadow loops or only the masked spins gave no gain (4.0 to 4.4 fps), so the count has to come down.
Files: src/ui/chrome.css:172-173, 333, 639, 654, 807-809, 855, 1025, 1073, 1078, 1241-1261; src/dig and src/vault entry buttons
Fix: Set a budget of six looping animations at idle. Animate only the single best thing to do next (the cheapest affordable card, or the claim bar). Remove the per-card crest spin, bob and glint; bake the ray wheel into the crest picture. Drop the nav icon bobbing, and move the coin and gem turn to an event when the value changes. Replace mask-image spins with one pre-faded WebP and clip-path glints with a small star image. Add animation:none by default and an is-lively class set by one scheduler.

## [4] The first tap builds the whole audio graph before the swing responds
The first gesture creates the AudioContext, three convolution tails, the room and an instrument sample inside the same event. The player's very first press is the slowest one in the session, so the game feels sticky at the first impression.
Evidence: firsttap.cjs, thread CPU time: tap 1 = 95 ms of script, tap 2 = 16 ms, and tap 2's own handler was about 2 ms. Inside tap 1: buildMix 74, reverb 73, renderInstrument 59, buildRoom 52, impulse 49 (wall ms). Under load the handler took 488.9 ms against 1.6 to 2 ms for later taps. Chromium here probably ran at 44.1 kHz and missed the 48 kHz cache; a phone at 48 kHz avoids that share if the pre-warm has finished.
Files: src/audio/sound.ts:375-425 (build, unlock), 171-195, 205-262; src/audio/music.ts:64-115
Fix: In the gesture, only create the context, call resume() and start the one-sample silent source. Build the mix, reverbs and room in the following tasks, one per setTimeout, with the dry path connected first so the first hit still sounds. Compute the tails for ctx.sampleRate in the Worker, or ship one short impulse file. Use one shared hall convolver in place of two 2.4 s ones, which also saves audio-thread power.

## [4] The first breaks create sprites and read pixels back inside the impact frame
The impact is the most important half second of the game, and it is where missing sprites get painted: chunks, glows, rock bits, orbs, splinters, the held room and trimmed bounds. boundsOf calls getImageData, which forces the picture to be decoded and copied on the spot. prewarm covers the halves, burst and shards, but not these.
Evidence: breaks.cjs, one COMMON break: worst frame created 14 canvases and 24 gradients, with 3.62 MP of offscreen painting and 2 getImageData calls. Callers: chunkSprite 6, glowSprite 5, rockSprite 4, orb 5, splinterSprite 2, boundsOf 2, shaftSprite 1, drawHeldRoom 1. On the later MYTHIC run no readback happened, so this is a cold-cache cost that hits each new rarity, colour and place.
Files: src/render/blit.ts:48-90, src/render/geodeRenderer.ts prewarm (about line 757), src/render/geodeSprites.ts:200 and 300, src/render/fxSprites.ts:142, src/render/renderer.ts:191-207
Fix: Compute the trim bounds in the asset build and ship them in geodeMeta.ts, so boundsOf never reads pixels at run time. Extend prewarm to paint, one per idle frame, the chunks for this tier, the glow, flare, shaft, splinter and ring for the rock's actual crystal colour, and the rock bits. Allocate heldRoom in setLayout. Add a debug counter that fails the test if any canvas is created between impact and +1.6 s.

## [4] Each crack throws out up to 40 animated DOM nodes on top of the canvas particles
A tap makes a ring, 14 bits and a shockwave, and a Perfect or Jackpot adds 12 or 26 more plus another ring. Every one is an element with its own WAAPI animation and its own layer in WebKit, a third of them with clip-path. The impact handler also forces a synchronous layout while those nodes are being added. The canvas already has a pooled particle system built for this.
Evidence: breaks.cjs: up to 27 DOM nodes created in one frame on a COMMON break and 29 on MYTHIC. idle.cjs: 305 child-list mutations on layer-fx in four cracks. prof2.cjs: 29 layouts and 70 style recalculations over 191 frames across two cracks, against 2 and 3 at idle. dock.ts impact() runs `void crack.offsetWidth` and then centreIn(), which reads two rectangles.
Files: src/ui/dom.ts:123-168 (burst, MAX_SPARKS 90), src/ui/dock.ts:374-405 (strike), 516-524 (impact)
Fix: Give the dock one small canvas, sized to the CRACK button plus a margin, and draw these bits with a pool like Vfx, cleared when empty. If they stay in the DOM: reuse 24 permanent nodes, cap a tap at 6 and a Jackpot at 14, and use a star image in place of clip-path. Cache the button's rectangle from the ResizeObserver. Restart the hit flash with element.animate(), which needs no offsetWidth read.

## [4] Pictures are fetched but not decoded, so the first draw of each decodes on the main thread
The new commit fetches the remaining pictures in the background and deliberately does not decode them, and sprite() treats img.complete as ready. In WebKit the first drawImage of an undecoded WebP decodes it synchronously. Opening the Dig, Map, Vault or a new place for the first time will hitch. The old build had the opposite fault: it decoded everything at boot.
Evidence: src/render/sprites.ts at 376d95c: warmSprites says 'Only the bytes are fetched: nothing is decoded', and sprite() returns the image when complete and naturalWidth > 0. Decoded sizes: 461 pictures come to 213 MB if all are decoded (geode 54.5, dig 28.5, intro 28.1, workshop 23.4, skins 18.6 MB); dig walls are 675x1200, the map backdrop 720x1600. The hitch itself is reasoned from WebKit behaviour, not measured.
Files: src/render/sprites.ts (load, sprite, warmSprites), src/main.ts:36-38, src/dig/ui.ts:975, src/render/background.ts:197
Fix: Track decoded state: have sprite() return an image only after its decode() promise resolves, and start that decode on request. When a screen button is pressed, await decode() of that screen's group behind the opening animation, with a 400 ms limit. Decode the next place while the player is within 80% of its price. Drop references to intro/ pictures after Play, which frees about 28 MB, and to dig/ and vault/ art a minute after those screens close.

## [4] Load: the 13 MB page shows nothing for over 6 seconds on 4G
The served build is one 13.06 MB file with 11.85 MB of base64 pictures ahead of the CSS, so nothing can paint until it has all arrived. Two characters outside Latin-1 in the file probably make WebKit hold the script as 16-bit text, about 26 MB. Commit 376d95c, made during this review, already moves most pictures to files and helps a lot. The remaining page is still a blank screen while 5.5 MB loads.
Evidence: boot.cjs at 20 Mbit/s and 60 ms. Served build: response finished 6,156 ms, first contentful paint 7,372 ms, title at 7,783 ms. New tree: 2,694 ms, 4,792 ms and 6,937 ms, with 250 requests in the first seconds. The new page is 5,513 kB (3,262 kB gzip). index.html has no loading picture, only an empty shell. The character scan found one infinity sign and one ellipsis above code point 255.
Files: index.html, vite.art.ts, vite.config.ts, src/render/sprites.ts
Fix: Put the CSS and a small inline splash (logo at about 20 kB, a progress bar, background colour #2E160B) in the head before the script, so something shows within a second. Inline only the title screen's pictures and the first place; aim for under 2 MB of HTML. Hold warmSprites until Play is pressed, and drop it from 6 to 3 at once so it does not compete with music. Escape the two characters as \u221e and \u2026.

## [3] Glowing shadows are animated by repainting them
The attention pulses animate box-shadow with 16 to 20 px blur and up to seven stacked shadows. Box-shadow cannot be composited, so every step re-rasterises the element on the CPU at dpr 3. steps(6) limits the rate but not the cost per step, and up to four can run together. In Fever, the CRACK glow pulses a 34 px blur every 0.4 s, at the moment the canvas is also busiest.
Evidence: Keyframes in the built CSS: goal-beckon, beckon-gold, beckon-ring, chest-glow and fever-glow (0 0 34px 16px) animate box-shadow; hot animates filter: brightness. trace.cjs at idle: 195 raster tasks over 13 frames, or 50.6 ms of raster per frame and 19 ms of style per frame, against 4 raster tasks over 66 frames with the loops off. That total covers all loops, not only the shadows.
Files: src/ui/chrome.css:138, 277, 318, 468, 1118-1120, 1188; src/ui/kit.css:70; src/ui/goals.css:98
Fix: Paint the bright glow once on a ::after pseudo-element, either as a static box-shadow or a nine-slice glow image, and animate only its opacity. Do the same for fever-glow. Replace the brightness pulse on the fever bar with an opacity pulse on a white overlay.

## [3] The buddy bonus tag is measured and redrawn from scratch every frame
drawTag tries up to five positions, calling measureText for each candidate, then fills three rounded pills, builds a gradient, and strokes and fills text plus pips. It repeats this 60 times a second for a label that changes about once every few seconds. Stroked text is one of the slowest Canvas 2D calls in WebKit.
Evidence: prof.cjs over four cracks: drawTag was 636 ms of self time, the largest named game function after drawImage (1,904 ms). In prof2.cjs it was 313 ms over two cracks.
Files: src/render/bgChips.ts:173-263
Fix: Render the tag to one cached canvas keyed on percent, chip count, max, chosen layout and dpr, and drawImage it with the pop scale and fade. Choose the position when the stage or text changes, not per frame. Do the same for the small tags in vfx.ts drawText (lines 700-725), which also measure and stroke text on every frame of their life.

## [2] The tutorial asks the page about open overlays every frame, forever
tutorial.update runs each frame even when the tutorial is finished. It calls blocked() twice, and each call runs querySelectorAll over a long list of attribute selectors, then getClientRects and getComputedStyle on anything found. getClientRects forces a layout if anything changed earlier in the frame, which hud.update often has. It also toggles a root class each frame.
Evidence: tutorial.ts:527-535: blocked(v) is called for traitLabel and again further down. The idle profile showed 38 ms in blocked/querySelectorAll over 65 frames, and 141 ms in querySelectorAll during two cracks. The nudge code nearby already carries a comment warning about this kind of per-frame read.
Files: src/tutorial/tutorial.ts:527-534, 557-560; src/tutorial/traitLabel.ts:65; src/ui/dom.ts:350-356
Fix: Have the HUD expose one boolean, already known from drawers.kind, digScreen.open, vaultScreen.open, rewards.active and celebrations.active, and pass it to tutorial.update. Compute blocked once per frame. After TUTORIAL_DONE, run the tip logic at 4 Hz. In the art loop, take canvas sizes from a ResizeObserver so clientWidth is not read on every painted card each frame.

## [2] The room is copied, clipped and re-lit more than it needs to be
Every idle frame blits the full-screen still, then clips to the window's curved glass path and draws the full-size base picture again to restore a small window, then the panes, then a second sunbeam pass in screen mode. Twelve times a second the still itself is rebuilt with a full-canvas copy plus the half-resolution beams. It is affordable, but it is the largest canvas cost and it runs constantly, so it drives heat and battery.
Evidence: breaks.cjs idle: median 2.99 MP per frame against a 0.89 MP canvas; Scene.draw alone accounts for 1.78 MP of requested blits (the clip limits what is actually shaded). refreshStill painted 22.3 MP offscreen in 60 frames.
Files: src/render/bgScene.ts:252-317, src/render/renderer.ts:182-207
Fix: Cut a window-sized patch from the base once and draw that inside the clip in place of the whole picture. Rebuild the still at 6 Hz, as the held room already does, or keep the beams as one separate half-resolution sprite drawn directly. In lean mode, hold the beams still. If the bench has had no tap for 20 s, drop the whole canvas to 30 fps.

## [1] Small per-frame garbage in the particle and coin code
The pools are preallocated, but the code around them allocates: spray spreads a new options object per particle, each emit call passes a literal, drawCoins creates a closure and several arrays per coin per frame, the after-images spread three pose objects, rimRunner filters and sorts the outline each time it runs, and css() builds strings with toFixed. It adds short collections during breaks.
Evidence: trace.cjs with loops off: 36 minor collections in 66 frames, 95 ms in total (the counts include harness overhead). prof2.cjs: garbage collector 329 ms over two cracks, against 54 ms in 4 s of idle.
Files: src/render/vfx.ts:213-232, 646-684; src/render/renderer.ts:719-726; src/render/geodeRenderer.ts:136-157; src/render/geodeUtil.ts:43-47
Fix: Write spray results straight into the slot. Move the coin path function out of the loop and return x and y through module variables. Cache rimRunner's sorted rim on the Geometry object. Do this last; it matters far less than the items above.

## Idea: One liveliness scheduler for the whole HUD
Why: The dock is busy everywhere, so nothing stands out, and it costs layers and battery. Top mobile games animate one call to action at a time.
How: Keep a ranked list: claim ready, chest open, affordable upgrade, skill point, then CRACK. Every 2 s give the top entry an is-lively class for one 1.2 s animation, then rest. Everything else stays still. This also gives the player a clear next step.

## Idea: A spoken frame budget, tested on every build
Why: Smoothness slipped because nothing fails when it gets worse. Section 5.11 of docs/DESIGN_V7.md is still open and needs numbers.
How: Suggested limits: at most 6 running animations and 40 layers at idle; no canvas creation or getImageData from impact to +1.6 s; at most 60 idle and 180 break drawImage calls; at most 3.0 MP idle and 4.0 MP break per frame; at most 12 DOM nodes per tap; first contentful paint under 1.5 s at 20 Mbit/s. All are counts, so they stay stable on a noisy machine. The scripts in the audit/perf folder already measure most of them.

## Idea: Move break-only art to a worker with OffscreenCanvas
Why: More skins, places and titans mean more tinted halves, shards and glows to bake, and each is a possible hitch.
How: Check for OffscreenCanvas with a 2D context (Safari 16.4 and later). Send the decoded ImageBitmap once, bake halves, shards and tints in the worker, and return them with transferToImageBitmap. Keep the current one-per-frame prewarm as the fallback.

## Idea: A Smooth or Sharp picture setting
Why: Automatic quality will sometimes guess wrong, and a player who dislikes lag should have a say.
How: Add a three-way switch in Settings: Auto, Sharp (dpr 1.75, full effects) and Smooth (dpr 1.5, lean effects, no idle loops). Store it in the save. In Auto, change things only at a place change so the player never sees the resize.

## Idea: Hide loading behind the opening animation
Why: The Map, Dig, Vault and new places will need art that is not decoded yet, and a hitch or pop-in looks cheap.
How: Give each a 350 to 450 ms door, curtain or rock-slide transition made of a single already decoded picture. Start decode() on pointerdown and open when the group is ready, or at the time limit. The wait then feels like part of the game.

# audit:dig

The Deep Dig works and the rules are clear, but it is one small puzzle repeated: go down, sniff for cold air, press Bank or Go deeper. Most of its content is out of reach. In a simulation with the project's own dig bot, a sensible player with no gear ends around floor 4, and even with every gear maxed (21,210 ore) only about 2% of runs get past the third boss. So two of the four worlds, two of the four bosses and the Starfall hammer are almost never seen. The first two bosses die in 4 and 6 taps and never threaten you. The board is brown on brown and drawn below iPhone resolution, with display-stand crystals pasted on dirt and relic icons that do not match their names. It needs a depth and reward curve people can climb, bosses that fight back, floors that differ, and a lit, sharper cave.

## [5] Most of the mode is unreachable: worlds 3 and 4, bosses 3 and 4 and the Starfall hammer
You start every dig at floor 1 with 24 swings and earn only 3 back per floor, while a floor costs 8-10 swings to clear. The run is always bleeding out, so nearly every dig ends in the brown Old Workings. The Depths tab advertises floors 10, 15, 20, 25 and 30 as goals an ordinary player will not reach.
Evidence: I ran the repo's tests/digBot.ts against src/dig/model.ts (250-500 runs per setup; it is a sensible player, not an expert).
- No gear: median floor 4, 90th percentile 7-8, and only 29-45% of runs even reach floor 5.
- All gear at maximum plus the Starfall hammer: median floor 8, 10% reach floor 11, 1.8% reach floor 16, 1% reach floor 20.
- Code: START_SWINGS=24 and DESCEND_SWINGS=3 in src/dig/data.ts:49-51.
Files: src/dig/data.ts (START_SWINGS, DESCEND_SWINGS, MILESTONES, bossHp), src/dig/model.ts (start, newFloor), src/dig/uiArt.ts MOODS, src/dig/uiCamp.ts
Fix: 1. Add mine-cart checkpoints: beating a boss for the first time unlocks a start at the next floor (6, 11, 16), chosen on a camp shaft map. Give a skipped-floor relic draft so the build is not empty.
2. Raise DESCEND_SWINGS to 5 and give 10-12 swings plus a full lamp for a boss kill.
3. Shorten each world to 4 floors: 3 plus a boss.
4. Tune with digBot until a no-gear player beats boss 1 in about 60% of digs, sees world 2 in the first 3 digs and world 4 within about 25 digs.

## [5] Bosses are 4-6 taps with no threat, no intro and no real pattern
The boss is the headline moment and it is the easiest floor. The Drifter dies to 4 taps on a big glowing circle. The Iron Shell's trick is broken: once a plate is cracked it stays cracked, so you tap that same square until it dies. The Tremor only adds a rubble block every third swing. Nothing costs swings or haul, and nothing times out. The boss simply sits there on arrival.
Evidence: - Pictures b5-02 to b5-05: 20/20, 14/20, 8/20, 2/20, dead on the fourth tap with an early hammer and no Power Swing.
- Pictures b10-02 to b10-05: Iron Shell loses -2, then -6 on the same square.
- Code: src/dig/model.ts:483 `strong = b.cracked.includes(i)` is never cleared. Boss health is 20/28/36/44 (data.ts:93) against 6 damage per good hit.
- b10-00: already in place, no entrance.
Files: src/dig/model.ts (hitBoss, quake, damageBoss), src/dig/data.ts (BOSSES, bossHp), src/dig/uiBoard.ts, src/dig/ui.ts
Fix: 1. Aim for 12-16 hits in three phases, with segment marks on the health bar, a roar and a new pose at each.
2. Give each boss a telegraphed attack. Drifter: marks a row red for two swings, then buries it. Iron Shell: a cracked plate breaks off after its strong hit, so you must open all the plates to expose the heart. Tremor: rubble falls on marked squares and an unanswered slam costs 2 swings. Star Eye: the gaze steals a relic for 3 swings unless you hit a mirror block.
3. Put a visible counter on the boss, not only text.
4. Add a 1.2 s entrance: dark cave, eyes light up, name slam, health bar fills.

## [5] The board is flat brown on brown and does not look like a cave
About 25 of 30 blocks are covered by a 50% brown dim, on a brown board, over a brown wall. Each material has two tiles, always facing the same way, so the same white pebble repeats across the grid. Blocks are separate rounded squares with gaps, so digging never carves a tunnel: opened cells are just another dark brown square with a faint seam. This is the screen people look at for the whole mode, and it reads as a spreadsheet of dirt.
Evidence: - Close-ups c1.png and c6.png: the pebble tile repeats 4-5 times in one row.
- a-13-stairs-1.png: the dug path is almost the same value as the unlit blocks.
- dig.css:293 `.dg-cell.is-shut .dg-dim { background: rgba(30, 12, 4, 0.5) }`.
- uiBoard.ts:150 picks one of only 2 variants.
Files: src/dig/uiBoard.ts (paintCell), src/dig/dig.css (.dg-cell, .dg-dim, .dg-board), art/dig.py
Fix: 1. Draw the board as one rock mass: no gaps, 4 variants plus mirroring, and edge pieces so opened cells join into a carved tunnel with a lit rim, shadow under the overhang and loose rubble.
2. Replace the flat dim with light: a warm lantern pool that follows the last dug cell and spreads down the tunnel, with cool darkness beyond.
3. Give each world a contrasting back wall (teal or slate behind the brown soil).
4. Put small living details in the open tunnel: drips, a mine-cart rail, props, glowing mushrooms.

## [4] Vein crystals are trophies on display stands stuck onto dirt
The veins reuse the Crystal shelf art, so each crystal in the rock sits on its own metal plinth with claws, blue gems and gold trim. Three identical trophies in a row look pasted on, spill over the block edge, and are far brighter than anything around them. The result looks like mixed assets.
Evidence: Pictures c1.png (orange pyramid and turquoise orb on jewelled stands in soil), a-15-floor-2.png (green crystals on a purple and gold base) and c3.png (pink lotus on a blue base). Code: uiArt.ts:41 VEIN_CRYSTALS and uiBoard.ts:154.
Files: src/dig/uiArt.ts VEIN_CRYSTALS, src/dig/uiBoard.ts:154, src/dig/dig.css:308, art/dig.py
Fix: Render six raw vein pieces in art/dig.py: crystal points growing out of the rock face with no base, a cracked-rock socket and coloured light on the soil. Make left, middle and right pieces so neighbours in a vein join into one seam. Keep the shelf trophy only for the fly-out, when a crystal becomes a prize.

## [4] Every floor is the same floor
A non-boss floor always holds the same shopping list: 2 veins, 4 coins, 3 ore, 1-2 dynamite, a flask, gas, and a chest on even floors. The only task is always to find the stairs, which are always in the lower rows, so the best plan is always to dig straight down. There are no rooms, events, choices of path, keys, doors, enemies or special blocks. Worlds change the tint, not the rules. About 45% of blocks on early floors contain nothing at all.
Evidence: - src/dig/model.ts:249-267 (makeFloor) has a fixed list, and stairs sit at row >= 2 or 3.
- Simulation: 12.5-14.6 empty blocks out of 30 on floors 1-4, and 7.6-9 swings per floor.
- Pictures a-06 (floor 1), a-15 (floor 2) and k-00 (floor 4) differ only in where the icons sit.
Files: src/dig/model.ts (makeFloor), src/dig/data.ts, src/dig/types.ts (Find), src/dig/uiBoard.ts
Fix: 1. Replace the single Go deeper button with a choice of two or three shafts, each showing its floor type.
2. Floor types: Crystal Cavern (huge veins, few swings), Collapsed Mine (dynamite chains), Vault Room (find a key to open a locked chest), Merchant (spend haul on swings or relics), Flooded Floor (a pump lowers water row by row), Golden Floor (rare, all treasure).
3. Give each world one new block: Grotto mirrors that extend a hit in a line, Magma blocks that explode if left too long, Abyss blocks that swap places.
4. Make empty blocks sometimes drop a coin, a bug or a fossil piece.

## [4] Permanent upgrades are priced for hundreds of digs
Gear is the reason to come back, and the first purchase is out of reach after the first session. A dig brings home about 10 ore, the cheapest gear costs 50, and a lantern takes 25 rocks. The two starting lanterns buy nothing, so the camp opens on a wall of grey buttons.
Evidence: - Simulation: 9.5 ore per dig with no gear, 16.8 with a few levels, 23.6 mid-game, 38 at maximum.
- GEAR_COSTS in data.ts:180 totals 21,210 ore, which is roughly 900 or more digs and over 20,000 rocks.
- a-01-camp.png: all visible gear greyed out at 0 ore.
Files: src/dig/data.ts (GEAR_COSTS, floorOre, blockOre, LANTERN_CRACKS), src/dig/uiCamp.ts
Fix: 1. Make each gear's first level cost 10-15 ore, so dig 1 always ends in a purchase, then grow about 1.6x.
2. Triple ore from floor 6 down so depth pays in progress.
3. Aim for one gear level per 1-2 digs in the first 15 digs and full gear at about 120.
4. Give each gear a visible change at levels 2, 4 and 6: a new pick model, wider lamp light on the board, a bigger bag beside the haul.

## [4] There is almost nothing to decide and no skill in a swing
You tap a lit square and it loses a hit. Power Swings are random. There is no timing, aim, combo skill or tool to choose, which is weaker than the main game's timing bar. Two large grey buttons reading Find the stairs first sit under the board for nearly the whole run, using the best thumb area for nothing.
Evidence: - Pictures a-06 to a-12 and b5-02 to b5-05: both bottom buttons are disabled throughout.
- ui.ts:384 tap() is one tap with no input quality.
- model.ts mine(): power comes from roll() only.
Files: src/dig/ui.ts (tap, actions row), src/dig/model.ts (mine), src/dig/dig.css (.dg-actions)
Fix: 1. Replace the dead buttons with a tool belt until the stairs are found: Drill (clears a column), Lantern Flare (shows a 3x3), Dynamite (throw anywhere). Charge the tools by digging, and slide Bank and Go deeper in when the stairs open.
2. Add a skill layer: holding a block charges a heavy swing, and releasing on the glint makes it a Power Swing.
3. Let players carry dynamite they find instead of it only exploding where it lies.

## [4] Blocks, bosses and finds are drawn below iPhone resolution
On a dpr 3 phone a block covers about 213 device pixels but its picture is 152. A boss covers about 660 but its picture is 384. Both are stretched 1.4 to 1.75 times and look soft beside the crisp text and crystals.
Evidence: File sizes: tile-soil-0-0.webp 152x152, stairs 144x144, peek-coins 136x136, boss-soil.webp 384x384. Measured `.dg-cell` is 71 CSS px at 390x745, and the boss spans three cells. The softness shows in c6.png, a dpr 3 capture.
Files: src/assets/dig/*.webp, art/dig.py, art/dig_bosses.py
Fix: Re-render tiles, pits and stairs at 224 px, finds at 192 px and bosses at 720 px. The tiles are only 3-4 KB each today, so the cost is small. Load only the current world's tiles and its boss, then preload the next world during the ride down.

## [3] Relic pictures do not match their names, and the draft is thin
Dragon Fang is a cute skull, Amber Resin is a light blue water drop, Timber Brace is a pink heart, Ore Sieve is a cog and Daredevil Charm is a clover. On the board a relic is only its picture, so players cannot recall what they carry. The draft is three text rows on a dark panel. It does not show the relics you already hold, and picking one only adds a chip to the top row.
Evidence: Pictures c5.png (skull labelled Dragon Fang, heart labelled Timber Brace) and b20-06-relic.png (blue drop labelled Amber Resin). Code: RELIC_ART in uiArt.ts:46 maps relics to generic icons. showRelics (ui.ts:808) does not list carried relics.
Files: src/dig/uiArt.ts RELIC_ART, art/dig.py, src/dig/ui.ts showRelics, src/dig/dig.css (.dg-relic)
Fix: 1. Render 17 proper relics: a carved fang on a cord, an amber lump with a bug, a braced timber beam, a brass sieve.
2. Make the draft three tall cards that flip out of the opened chest, with large art, a rarity frame and one big effect line.
3. Show carried relics along the bottom and draw a link when a card completes a combo.
4. Show each relic working: Fang gives every third swing a bite mark and a 1-2-3 counter, Flint puts a flame on the first block.

## [3] The same prize has two different pictures
Coins on blocks are plain orange star coins, but the coins that fly out and sit in the haul are the game's gold diamond coin. Ore on blocks is a cluster of dark blue balls, but ore in the haul is a grey rock with cyan crystals. Gems on blocks are green, but the gem currency is blue. The swings flask is a teal potion with a plus sign and nothing on the board says it gives swings.
Evidence: c3.png shows star coins in the bottom row beside the +941 diamond coins. In k-00-last.png blue ball clusters are on the board and a grey-cyan rock is in the haul pill. In b10-02-reached.png a green gem is on the board and a blue one is in the pill.
Files: src/assets/dig/peek-coins, peek-ore, peek-gem and peek-swings.webp, art/dig.py, src/dig/uiBoard.ts PEEKS
Fix: Re-render the block finds from the same models as the HUD icons, half buried in the rock: the diamond coin, the cyan-crystal ore and the blue gem. Turn the flask into a small lunch pail or oil can with a pick mark and a +4 tag.

## [3] Flying loot covers the numbers and words that matter
Every vein crystal swells to about 1.7 blocks, throws rays and rises over the goal card and the swings counter. It hides the first-time lesson while the player is reading it, hides the swings number on the last swing, and hides the BOOM! text.
Evidence: a-07-hit-crystal.png: the crystal and rays sit on the line that explains cold air. k-00-last.png: the crystal covers the swings count under the Last swing! warning. a-16-hit-tnt.png: the crystal covers the M of BOOM!. Code: fly(..., s * 1.15, true) at ui.ts:528.
Files: src/dig/uiFx.ts (loot, rays, word), src/dig/ui.ts fly()
Fix: Keep the hero moment inside the board: cap the rise at the board's top edge, then shrink to 24 px before crossing the HUD and curve to the haul pill along the right side. Draw rays only while over the board. Draw words above loot. Skip rays when a lesson or low-swings warning is showing.

## [3] The first boss win is buried under two full-screen cards
Beating a boss at a new depth runs the kill, then the hammer forge scene, then the relic draft, one after another. By the code the forge starts 1.9 s after the blow. The depth reward text gets about 1.4 s, the stairs light up only 0.5 s before the screen changes, and the coins have barely landed.
Evidence: b10-05-hit.png shows BOSS DOWN! and Depth 10 reward! at strength while the anvil fades in over them; my machine was overloaded, so a phone will overlap less. b5-07 to b5-11 show the forge directly after the fourth tap. Code: holdFor(1900) at ui.ts:675, and hud.ts:632 pushes the hammer celebration as soon as the dig is not busy.
Files: src/dig/ui.ts (boss-down, milestone, busy), src/ui/hud.ts:632
Fix: 1. Let the kill breathe: 0.25 s slow motion on the last hit, the boss bursts, and a physical chest drops where it stood.
2. The player taps the chest and coins, gems, keys and the relic draft come from it.
3. Hold the hammer forge until the run is banked or the player returns to camp, with a small Hammer won tag on the haul until then.

## [3] The end screen is mostly empty and gives no reason to dig again
A win is the word Banked!, one line, one row of three numbers and two buttons in the middle of a brown field, with the old floor faintly visible behind. It has no story of the run, no progress toward gear or the next depth prize, and no best-run comparison beyond a few words. The cave-in version is the same with a To camp button.
Evidence: b20-08-summary.png and k-03-sum.png: around 60% of the screen is blank. ui.ts:853 showSummary holds only floor, haul, lost and milestone.
Files: src/dig/ui.ts showSummary, src/dig/dig.css
Fix: Build a run recap that plays in order:
1. A shaft picture with the miner dropping to the floor reached and a flag at the old best.
2. The haul counting up into a mine cart.
3. Badges for best chain, veins cleared, boss beaten and new relics.
4. An ore bar filling toward the next gear level, with an Upgrade button right there.
5. The next prize, for example Floor 10, Ember hammer, 3 floors to go.
On a cave-in, show how far the stairs were.

## [3] The camp is a settings page, not a place
The mine mouth picture takes about 270 px and does nothing. Below it, tabs and flat cards list gear three at a time, with the fourth cut off and Assay Scales hidden. Depth progress, the best hook, sits behind a tab as a list of grey rows. Nothing in the camp changes as you buy gear or go deeper.
Evidence: a-01-camp.png (Rope clipped by the perk bar), k-04-camp.png and k-05-depths.png (greyed rows, tiny 30 px bosses).
Files: src/dig/uiCamp.ts, src/dig/dig.css, art/dig.py (mouth)
Fix: 1. Make the camp a tall cutaway of the shaft that you scroll: camp at the top, then each world with its own colours, boss portraits in alcoves, prizes on ledges, your flag at the deepest floor and checkpoint carts to start from.
2. Place gear as objects in the camp scene (pick rack, lamp hook, rope coil) that you tap to upgrade and that change look with levels.
3. Keep Descend fixed at the bottom.

## [2] The board shifts when a boss dies
The boss health bar is removed from the layout at the kill, so the whole board jumps up by about 20 px in the middle of the biggest moment. On a boss floor it sits lower than on every other floor.
Evidence: The board's top edge is at about y=218 in b20-03-hit.png and about y=197 in b20-04-down1.png. Code: bossBar.hidden = !boss at ui.ts:293.
Files: src/dig/ui.ts:293, src/dig/dig.css (.dg-bossbar)
Fix: Swap the goal card for the boss bar on boss floors in the same 58 px slot: name, trick line and a thick segmented bar. The board then never moves, and the fight gets a proper bar in place of today's thin strip.

## [2] The status area repeats itself and boss damage lands on the wrong things
The title row, goal card and swings row use about 195 of 745 px. The card shows the same sentence about losing 75% on every floor. Boss damage numbers float on the block above the boss, so -2 appears printed on dynamite or a crystal.
Evidence: a-10, a-15 and a-16 all carry the same card. b10-03-hit.png: -2 sits on the dynamite block. b15-03 and b15-04: the numbers sit on the crystal. Code: word at mid.y - s * 1.6 in ui.ts, boss-hit case.
Files: src/dig/ui.ts (syncHud goal text, boss-hit), src/dig/dig.css
Fix: 1. Shrink the card to a one-line strip after the first dig and expand it only for lessons, low swings and stairs.
2. Give the space to a bigger swings meter drawn as a burning lantern that dims the cave as it runs low.
3. Pop damage numbers from the block that was hit, at 34 px or more with an outline, arcing off the boss.

## Idea: Mine-cart checkpoints and a shaft map
Why: Players see new worlds, bosses and hammers in the first week instead of almost never, and each boss kill unlocks something lasting.
How: Save checkpoints [6, 11, 16] when a boss is first beaten. DigController.start(floor) accepts an unlocked one and first gives two relic drafts. The camp becomes a scrollable cutaway of the shaft with cart stops, boss alcoves and a flag at the deepest floor. Retune with tests/digBot.ts.

## Idea: Pick your next shaft
Why: A choice every 10-20 seconds makes each run different and turns bank or go deeper into planning.
How: When the stairs open, show two or three shaft doors with a floor-type sign (Crystal Cavern, Collapsed Mine, Merchant, Vault Room, Elite, Golden). makeFloor takes a type and swaps its item list and one rule. Seed the choices from the run so a reload never changes them.

## Idea: Daily Dig with one fixed seed
Why: It gives a reason to open the mode every day and a clean score to beat, without any idle income.
How: One free lantern a day, a seed taken from the date, a named twist (double dynamite, no lamp, giant veins) and a depth target with bronze, silver and gold prizes. Show today's best against your past week on the camp board. makeFloor already takes a seed, so the logic is small.

## Idea: Treasures only the dig can give
Why: Today the haul is mostly coins the bench also pays. Unique, visible prizes make the mode worth choosing.
How: Hide fossil and artefact pieces in empty blocks: four pieces complete a set piece shown in the workshop or on the shelf. Add one hammer skin and one cave-themed workshop decoration per world, plus a trophy head for each boss with gold versions for repeat kills.

## Idea: A tool belt charged by digging
Why: It fills the dead button area with something exciting and gives the player clever plays, especially against bosses.
How: Three slots under the board. Chains and veins charge Drill (clears a column), Flare (reveals 3x3) and Dynamite (drag onto any block). Relics and gear improve them. Bank and Go deeper replace the belt when the stairs are found.

## Idea: A cave you light as you dig
Why: Light is the cheapest way to make the board beautiful and to make the search feel tense.
How: Paint the board on one canvas: joined rock mass, carved tunnel edges, and a lantern light mask that follows the last dug cell and spreads through opened cells. Swings left control its size, so the cave closes in on the last five and floods gold when the stairs open. Redraw only on a change to stay smooth.

# audit:vault

The skins are detailed when large, but the game hides them when they matter: at 390x745 the head and its impact burst sit behind the place plate, the VAULT button and the PERFECT star on every swing. The ceremony has two visibly broken moments: key icons spill out of all ten card backs, and crafting shows a melted yellow blob. It also spoils its own best find. The set is monotone: 10 of 15 skins average orange-brown on an orange-brown bench, none is mainly green, yellow, pink, white or black, and most are a barrel or disc on the same wrapped stick. The planned v7 list repeats several existing ideas (another lantern, another crown, another teapot-type vessel, another winter piece, more space orbs), so change it before modelling starts.

## [5] The skin and its impact burst are hidden behind the HUD on every swing
At 390x745 the wind-up carries the head under the 'Basalt Cliffs' plate and the VAULT button. The strike lands at the top of the rock, and the PERFECT star, plate and streak chip cover it. For Phoenix you only see a scrap of wing left of the word PERFECT. For Toadstool the head is not visible at all at contact. Skins are bought to be seen hitting, and the custom bursts (fire wings, lightning, supernova rings) are mostly wasted.
Evidence: audit/vault/swingf.png, frames sf-phoenix-0 to 9 and sf-toadstool-0 to 9 (one game frame apart); swing.png for riverslate, phoenix and starheart. src/shared/layout.ts:99 puts impact at (gx + 0.08r, gy - 0.84r), which is under the plate at this height. src/render/renderer.ts:733 draws the burst at that point.
Files: src/shared/layout.ts, src/render/hammerSwing.ts, src/render/renderer.ts, src/ui/hud.ts, src/render/fxHeadline.ts
Fix: Move the strike point to the upper-right shoulder of the rock, about (gx + 0.42r, gy - 0.52r), and lower the wind-up arc so the head stays below the plate. Fade the place plate and VAULT button to 0 over 80 ms at swing start and back 350 ms after impact. Delay the grade word by about 120 ms and place it clear of the impact point. Accept it only if all 15 heads are at least 80% visible at contact at 390x745.

## [5] Ten-key card backs are broken: a giant key hangs out of every card
The key on each face-down card is far too large, sits off-centre to the lower right, is cut off by the card below, and on the bottom row hangs about 75 px outside the card. All ten cards show it for about 3 seconds in the most expensive action in the vault.
Evidence: audit/vault/zoom.png (left panel) and op-TENEPIC-05 to 11.png. src/vault/vault.css:511 sets `.vo-back-key { height: 74% }` inside `.vo-back`, a grid with an automatic row (vault.css:501-508). The percentage has no definite height to resolve against, so the image falls back to its natural size.
Files: src/vault/vault.css, src/vault/uiOpening.ts
Fix: Give `.vo-back` `grid-template-rows: 100%` and `overflow: hidden`. Set the key to `height: 52px; max-height: 74%; width: auto; object-fit: contain`. Better still, use a proper upright card back with an embossed vault crest. Add a test that the key's box stays inside its card.

## [4] Ten-key reveal spoils the best find and then shows it again
All backs are the same teal and flip in roll order. In my run the Legendary turned over third as a small list row, then seven lesser finds followed, and only afterwards did it get its big moment. By then it was old news. Results are a two-column list with 11 px labels and hammer pictures about 45 px wide, so it reads like a receipt.
Evidence: audit/vault/open-ten.png frames 07 to 17. src/vault/uiOpening.ts ten(): cards flip in `finds` order and `reveal(best)` runs after every card is already face up. vault.css:499-500 for the text sizes.
Files: src/vault/uiOpening.ts, src/vault/vault.css
Fix: Sort for display: commons first, best last. Light each back's rim in its rarity colour just before it flips, and let Epic or better shake and crack. Leave the best card face down in the centre and flip it straight into the full reveal. Use portrait cards (3-4-3 or 5x2) at least 70 px wide with only picture, frame and NEW or +dust. Show names on tap.

## [4] Crafting ceremony is a shapeless yellow blob
A crafted Legendary, the longest grind in the vault, fills up as a lumpy yellow shape with a stray eye hole. It reads as a flatfish or a potato, not a phoenix. There is no anvil and no hammer although the text says 'forging'. After that comes about a second of empty beam. The same silhouette routine gives the Celestial arrival a jagged black, smeared outline.
Evidence: audit/vault/zoom.png (middle panel), open-forge.png frames 01 to 06, cel-zoom.png (middle panel). src/vault/cosmos.ts:92-117 fattens the picture by 11 and 19 px in 12 to 16 stamped copies, which fills all inner gaps and leaves scalloped edges.
Files: src/vault/cosmos.ts, src/vault/uiOpening.ts
Fix: Drop the fat rim to a 3 to 4 px outline. Show the real skin image tinted white-hot, with its inner lines kept, cooling to true colour from the bottom up. Put it on the Hammer Shop anvil and have the player's own hammer strike three times, ideally one player tap per blow, each blow bringing in one real part (haft, head, ornament).

## [4] Single opening shows the prize twice with a dead gap between, and is 6 seconds every time
The reel stops on the winning card in full colour, so the surprise is over. The screen then dims to an empty plinth and pops up the same picture again. Every single key plays the same roughly 6.2 s sequence, including the tenth Driftwood duplicate. The doors open on a flat mustard rectangle, so the 'treasure room' behind them is empty. When the lock fades, a blank brown disc is left on the doors.
Evidence: audit/vault/open-common.png frames 04 (blank disc), 06 (flat yellow interior), 11-12 (winner shown), 13 (empty plinth), 14 (shown again). Timings summed from uiOpening.ts unlock(), swing(), reel(), reveal().
Files: src/vault/uiOpening.ts, src/vault/vault.css, art/vault.py
Fix: Let the reel stop on a face-down card with a rarity-coloured seam. The card flies to the centre and bursts into the skin, so there is one reveal and no gap. Put real depth behind the doors: a lit treasure corridor with gold heaps and pedestals. After the first few openings, default to a 2.5 s version for singles and stop the show only for a new skin or Epic and better. Keep the full version behind hold-to-savour.

## [4] Too much brown and orange: skins melt into the bench and into each other
Average colour of the pictures puts 10 of 15 skins between hue 11 and 35: driftwood, kettle, slate, baker's pin, toadstool, clockwork, koi, drum, phoenix, starheart. The workshop behind them is orange wood. All four Commons, 55% of all pulls, are brown or grey-brown. No skin is mainly green, yellow, pink, white or black.
Evidence: Measured from src/assets/skins/*.webp; audit/vault/stagecrop.png shows Driftwood, Baker's Pin, Clockwork and Kettle sinking into the wall; raw.png shows them side by side.
Files: src/assets/skins, art/skins.py, art/skins_lib.py, src/vault/skinArt.ts
Fix: Give each new skin one dominant saturated colour from the missing ones: leaf green, lemon, hot pink, porcelain white, glossy black, turquoise. Allow no new skin in the hue 10 to 40 range. Add a thin light rim just outside the dark outline on the stage so warm skins separate from wood. Recolour Commons: weathered turquoise paint on Driftwood, blue-green river stone for Slate.

## [4] Almost every skin is the same shape: a barrel or disc on one wrapped stick
In black, Clockwork, Baker's Pin, Slate and Driftwood are the same mallet. Drum, Leviathan and Starheart are the same round paddle, and Aurora is a spiky fan. All but the first Commons share the same coil-wound grip with rings and a pointed pommel. Only Kettle, Toadstool, Koi, Amethyst and Phoenix are recognisable at a glance.
Evidence: audit/vault/sil.png (92 px pictures over silhouettes) and raw.png (identical ladder-wrapped hafts from copperkettle onward).
Files: art/skins_lib.py, art/skins.py
Fix: Set two rules for new skins: the silhouette must be nameable at 60 px, and the haft must belong to the theme (bamboo, bone, rope, spine, candy cane, guitar neck, tree branch, chain). Rebuild the hafts of Phoenix, Aurora and Starheart, since they are the top prizes on the stock grip.

## [4] Planned v7 skin list repeats what is already here
In the design doc, 'Festival Lantern' is a second lantern next to Koi Lantern. 'Porcelain Teacup' sits beside Copper Kettle. 'Snow Globe' beside Frosted Pine. 'Coral Crown' beside both Leviathan's coral and Aurora's crown. 'Moon Well', 'Golden Globe' and 'Comet Tail' beside Starheart, Leviathan's pearl and the Cosmic and Starfall hammers. That is 7 of 15, including the only new Celestial.
Evidence: docs/DESIGN_V7.md section 5.8, compared with audit/vault/raw.png and hammers.png.
Files: docs/DESIGN_V7.md, src/vault/catalog.ts
Fix: Keep Acorn, Beach Bucket, Honey Hive, Cactus, Dragon Kiln, Compass Rose, Wind Chime and Titan Knuckle. Replace the seven repeats using the first idea below. The doc calls the ids final, so change them before wave 1 ships: once saved, an id cannot be renamed.

## [4] The player's first sight of the vault is a black blob and dead cards
With nothing worn and nothing owned, the pedestal shows Starheart as a black shape with a pink '?', marked 'Craft: 8,000' beside a dust count of 0. In the collection, unfound skins are near-black on dimmed olive or dark violet, so the prizes that should create desire look like empty slots.
Evidence: v7/tour/mid/12-vault.png, op-COMMON-00.png, audit/vault/grid.png panels 2 and 3. src/vault/ui.ts favourite() returns 'starheart'; vault.css:224-225 hides the portrait when locked.
Files: src/vault/ui.ts, src/vault/vault.css, src/vault/uiArt.ts
Fix: Show locked skins in full colour behind glass with a small lock and their rarity, and allow a full preview strike. Rotate the pedestal through the best unfound skins on first open. Keep a mystery silhouette only for one 'secret' skin.

## [3] No rising tension: the light never hints at how good the find is
Key, lock, doors and glow are the same gold for a Common and a Celestial. The reel strip is mostly grey commons, and the 0.5% Celestial landed between two identical Copper Kettles. There is no moment where the player leans in.
Evidence: audit/vault/open-cel.png frames 01 to 08 match open-common.png; cel-zoom.png left panel. uiOpening.ts states 'gold until the reel has stopped: nothing on screen may give the find away'.
Files: src/vault/uiOpening.ts, src/audio/cues.ts
Fix: Add honest escalation. As the wheel turns, the door seam climbs one step per clunk (white, blue, violet, gold, rainbow) and stops at the true rarity, with a rising note, a stronger haptic and a longer pause at each step. Avoid identical neighbours on the strip and slow the last three cards more.

## [3] Weakest skins, and exactly why
1) Sapphire Tide: the foam looks like lace or a comb, so the wave reads as a blue helmet with a brooch. 2) Copper Kettle: the copper is broken into hard random facets that look like camouflage. 3) Clockwork Gavel: brass, gears, pipe and clock face, almost the same as the Brass look every player gets free from Power upgrades. 4) Frosted Pine: a plain log mallet with a Christmas tree stuck on top, seasonal and with no single idea. 5) Aurora Crown: crown, crystals, snowflake, scrolls and aurora compete, and its floating shards look like loose bits at bench size. 6) Starheart: thin pink and cyan rings cross the star and gold crescent, so the 0.5% prize reads as clutter. 7) Thunder Drum: seen face-on with five white bulbs it reads as a clock or vanity mirror. 8) Baker's Pin: the smallest, thinnest head, lost on the bench.
Evidence: audit/vault/raw.png, stagecrop.png, big.png; hammers.png (top-left Brass hammer next to clockwork).
Files: art/skins.py, src/vault/skinArt.ts, src/vault/skinMeta.ts
Fix: Tide: one thick translucent curl with 5 to 6 big foam balls and a fish inside, no brooch. Kettle: smooth hammered copper with one broad highlight. Clockwork: rebuild as a cuckoo clock whose bird pops out on Perfect. Pine: make the icicle cluster the head and drop the tree. Aurora: remove scrolls and half the spikes, one huge crystal and one crown. Starheart: star 40% larger, one bold ring, darker crescent. Drum: turn it three-quarter so the drum sides and lacing show. Pin: thicken the roller by 35%.

## [3] Showroom: the pedestal is bigger than the prize
On the vault screen the hammer is about 120 px wide on a 390 px screen, narrower than the plinth under it. The handle is drawn over the plinth's front lip, so the hammer looks pasted in front of the stand, not on it. The view is idle only: the player never sees the swing, trail or impact burst before choosing. On the reveal screen the bottom third is empty while the hammer stays mid-size.
Evidence: audit/vault/showcrop.png, op-COMMON-14.png, open-cel.png frame 18. vault.css:191 (`width: min(66cqw, 30cqh, 300px)`), vault.css:193, vault.css:435-438.
Files: src/vault/vault.css, src/vault/ui.ts, src/vault/skinArt.ts, src/vault/uiOpening.ts
Fix: Make the stand about 46cqh with a flat plinth at 60% of the skin's width, and float the hammer above it with a contact shadow and a light column. Every 4 seconds, and on tap, swing it at a small geode and play the real trail and drawSkinImpact. On the reveal, grow the figure to about 52cqh.

## [3] The collection is buried under tables
The skins you own start 1,023 px down the page, below open buttons, next key, wanted, guarantees and an odds table. The key-earning list is lower still. Choosing a skin means scrolling past about a screen and a half of text panels, then being thrown back to the top.
Evidence: audit/vault/grid.png; measured .vs-collection offsetTop 1023, page height 2274 in a 685 px window. Order set in src/vault/ui.ts build().
Files: src/vault/ui.ts, src/vault/vault.css
Fix: Split into two fixed tabs: 'Open' (doors, buttons, next key, wanted, one compact guarantee bar) and 'My skins' (stand pinned on top, grid scrolling under it). Move odds and how-to-earn behind an 'i' button. Tapping a card should update the pinned stand without scrolling.

## [3] Top skins collide with the rock and the VAULT button at rest
Phoenix's right wing disappears behind the VAULT button and its left wing covers the rock. Aurora's spikes sit against the VAULT label and the screen edge. Starheart's planet and spikes touch the right edge. Koi Lantern's fish swims over the rock. The most expensive skins are the most cramped.
Evidence: audit/vault/big.png (all four stage pictures). src/vault/skinArt.ts fit(): 'spread' folds only some ornaments and only looks at the right edge, never at HUD buttons.
Files: src/vault/skinArt.ts, src/shared/layout.ts, src/ui/hud.ts
Fix: Pass the VAULT button's box to fit() and keep the rest pose below it: lower the pivot by about 0.15r and tilt the head outward. Or move VAULT to the left column under Deep Dig. Check all skins at 390x745 and 360x640 for zero overlap.

## [3] Hammer Shop and vault contradict each other
With Toadstool worn and visible on the bench, the Hammer Shop shows Wood Mallet with a green EQUIPPED ribbon and never mentions the skin. The CRACK button and Power card always show the same gold hammer. Once a skin is worn, a bought hammer or the Iron Pick look at Power 10 changes nothing on the bench, so those rewards feel empty.
Evidence: audit/vault/grid.png last panel (shop.png), taken with worn: 'toadstool'. stage-*.png all show the same CRACK icon. src/ui/dock.ts:313 uses the fixed hammerIcon(); drawStageHammer replaces the hammer completely when a skin is worn.
Files: src/ui/sheetShop.ts, src/ui/dock.ts, src/vault/skinArt.ts
Fix: In the shop, show 'Power: Wood Mallet' and 'Look: Toadstool Thumper' as two slots, with a Change look button into the vault. Put the worn skin's picture on the CRACK button. Let the equipped hammer show through the skin as a small gem charm on the haft and a tint in the impact sparks.

## [2] Celestial and Epic scenes lean fully on purple
The Celestial arrival fills the whole screen with violet for over 5 seconds and stays violet behind the result, so Aurora's own violet shards fade into it. Epic uses a violet halo, frame and card for every skin, so Koi Lantern and Thunder Drum sit on purple they have nothing to do with. The player has said they dislike purple overuse.
Evidence: audit/vault/open-cel.png frames 11 to 18; showcrop.png Epic row. skinArt.ts backdrop() uses '#b03cff' for EPIC and '#6a40ff' for CELESTIAL.
Files: src/vault/cosmos.ts, src/vault/skinArt.ts, src/vault/types.ts, src/assets/vault/frame-epic.webp
Fix: Make the Celestial sky deep midnight blue-green with gold and pearl light, tinted per skin (green for Aurora, amber for Starheart). Keep violet for the Epic label and thin frame line only, and light the backdrop from each skin's own accent colour.

## Idea: Sixteen skins with new shapes, colours and hafts
Why: The current set has no green, yellow, pink, white or black skin and few instantly readable shapes. These avoid all 15 skins, all 14 shop hammers and the planned items I would keep.
How: COMMON: Rubber Duck (lemon, squeaks and wobbles); Watermelon Slice (green and pink, seeds fly); Flower Pot (white daisy springing from a teal pot); Cat Paw (cream paw with pink beans on a yarn-wrapped haft). RARE: Bubblegum Machine (glass dome, gumballs rattle and spill); Boombox (hot pink and teal, speaker cones pump, equaliser trail); Lighthouse (white and red stripes, sweeping beam); Ship's Anchor (black iron, chain haft, splash). EPIC: Jade Dragonfly (four glass wings that beat, bamboo haft); Rex Skull (ivory fossil, jaw snaps shut on impact, bone haft); Grand Piano (glossy black, keys ripple and notes fly); Pinball Bumper (chrome and lemon, lights chase, score pops). LEGENDARY: Pharaoh's Scarab (turquoise beetle, wing cases open on Perfect, sandstorm); Rocket Fist (white and lime, boosters fire on the swing, smoke ring); Unicorn Carousel (white and pink, the ride turns, ribbon trail). CELESTIAL: World Tree (living tree with a glowing leaf crown that changes season with each streak step, root haft).

## Idea: Every duplicate levels the skin up
Why: Copies are only a small 'x3' badge and 5 dust. My simulation of the published odds gives about 6.7 different skins in the first 10 keys and 11.8 after 40, so repeats soon dominate and feel like a loss.
How: Copies 2, 3, 5 and 8 earn stars on that skin. Star 1 unlocks a second colourway, star 2 a richer trail, star 3 a bigger impact burst and new sound, star 4 a gilded or crystal finish. Show star pips on the card and play an upgrade flourish in place of the grey 'Duplicate' tag. Keep the dust as well. Looks only, no power.

## Idea: Collection sets with visible prizes
Why: The 8/15 counter pays nothing, so there is no near goal between openings.
How: Group skins into sets of four or five (Kitchen, Ocean, Garden, Sky, Machines). Finishing a set pays keys plus a matching bench decoration. Add track rewards at 5, 10, 15, 20 and 30 skins. Show the nearest one on the vault button: '1 more for the Ocean set'.

## Idea: Skins that react to how you play
Why: Active play should make the skin more alive. Today a skin looks the same at streak 0 and streak 20 apart from the generic gold charge.
How: Pass streak and fever state into Paint and give each skin three states: calm, warmed (streak 5+), blazing (fever). Kettle boils and whistles, Phoenix spreads its wings, Toadstool's face goes from smile to grin, the drum lights one lamp per hit. Give each skin its own hit sound on Perfect.

## Idea: Let the player turn the key
Why: The opening is watched, not played, although the player likes active play. A physical action makes each key feel earned.
How: Drag the key into the lock and rotate it with a finger past three clunks, each with a haptic and a brighter seam. An untouched key turns by itself after 2 seconds, and a tap still hurries it. For ten keys, swipe across the cards to flip them at your own pace, with the best one left for a final press-and-hold.

## Idea: Wished-for skin
Why: With 30 skins, chasing one becomes hopeless. By my simulation it already takes about 330 keys (8,000+ cracks at 25 per key) to own all 15.
How: Let the player star one skin per rarity. The next guarantee of that rarity gives the starred skin, and craft dust progress toward it shows as a bar on the vault button. State the rule in plain words beside the odds.

# audit:art

The individual renders (icons, hammers, ranks, chests) are close to good casual-game quality. The main stage, where the player spends nearly all their time, is the weakest picture in the game. All eight places are played in the same tan room, that room is a hazy mid-tone with almost no key light, and on this player's 390x745 screen the place plate covers the crystal crown of every Epic and Mythic rock. The 48 crystals are really about 20 silhouettes recoloured, and four of the eight rock types lean heavily purple. The title screen already shows a dark room with warm rim light and one glowing focal point, and the stage looks like a cheaper game beside it.

## [5] All eight places are played in the same room
Magma Rift, Frozen Cavern, Riverbank and Meteor Crater all show the same oak bench, teal wall, blue-sky window and green lamp. Only the rock texture changes. A place costing 180M or 800M coins gives no new scenery, light, ground or air, so the biggest purchase in the game has almost no visual payoff. The map promises lava, ice and a grotto that the player never gets to visit.
Evidence: /tmp/claude-0/s/834942362517/scratchpad/v7/audit/art/c_place.png shows eight identical backgrounds. Era is the only input to the room: Scene is built with (geo, era) in src/render/bgScene.ts:32 and roomPieces(era) in src/render/bgArt.ts. renderer.ts:612 already passes bgView.place, but nothing in src/render at HEAD reads it.
Files: src/render/bgScene.ts, src/render/bgArt.ts, src/render/background.ts, src/render/renderer.ts:612 and 887, src/render/palettes.ts, art/workshops.py, art/map_islands.py
Fix: Give each place its own stage picture, rendered in Blender from the biomes already modelled in art/map_islands.py. Use three layers: far vista, mid framing (cliffs, trees, ice or lava falls at left and right), and near ground with a place-specific stand (river boulder, basalt columns, sandstone slab, geode shelf, ice block, cooled lava, marble dais, crater rim). Add a per-place palette for key light, fog, rim light and motes. Keep the workshop eras as the dressing on the bench front, stand and lamp, so both progressions show. Crossfade on travel. Load only the current and next place.

## [5] The place plate hides the crown of Epic and Mythic rocks on this player's screen
At 390x745 the layout drops the crown margin, so the rock grows up into the reserved band. When the plate returns after the EPIC! or MYTHIC! word, it covers the tall blue centre crystal and the tops of the orange and pink ones, the parts that make the rock worth wanting. Common rocks also have their tops cut off in every shot. At 844px tall (the older tour pictures) the crown is clear, so this was probably missed in testing.
Evidence: k-mythic.png and k-fever.png in /tmp/claude-0/s/834942362517/scratchpad/v7/audit/art/, plus all six frames of c_era.png. Cause: src/shared/layout.ts:96-101 switches to TIGHT_CROWN 0.84 while the crowned art reaches CROWN 1.27. The plate also sits about 2px below the 42px band the layout reserves (measured bottom 167 CSS px, stage top 123).
Files: src/shared/layout.ts:36-45 and 96-104, src/ui/hud.ts (tier-chip), src/styles.css
Fix: Shrink the place plate to a slim ribbon of about 26px (name plus five small stars, no rock thumbnail, since the rock is right below it) or move it to the header row. Fade it to 0 while a Rare or better rock is waiting. In the tight branch use a crown margin of at least 1.15 for Rare or better and let the rock shrink about 10%. Add a layout test at 390x745 that asserts the crown bounding box clears the plate.

## [5] The room is a flat, hazy mid-tone with no lighting drama
Wall, window, bench and buddy all sit at the same middle brightness under a tan veil. There is no dark behind the rock, no strong shaft of light and no coloured rim on the rock. The gold rock nearly dissolves into the honey-coloured room. Top casual games put a bright, saturated subject on a darker, cooler, softer background; here everything is equally warm and equally bright.
Evidence: Measured on era0 to era5.png: mean brightness of the left wall, bench and right wall is 102 to 162 out of 255 in every era. cmp.png puts the stage beside the title room, where the dark teal wall and warm wood make everything read. The rendered wall-*.webp files are much richer than what reaches the screen. The haze comes from the calmZone glow, the lamp glow and the sunbeams, all blended with 'screen' in src/render/bgScene.ts (calmZone, lighting, sunbeams).
Files: src/render/bgScene.ts (calmZone, vignette, lighting, buildBeams), src/render/palettes.ts, src/render/geodeRenderer.ts
Fix: Regrade it. Drop wall brightness to about 60 to 80, shift it cool, and keep the bench warm. Replace the overlapping screen glows with one clear shaft from upper left that lands on the stand. Put a dark, slightly blurred pool behind the rock with a thin coloured halo at its edge. Bake a cool rim light onto the shadow side of every rock render and a warm bounce underneath. Target: squint at the screen and only the rock, the meter and the CRACK button should stand out.

## [4] The 48 crystals are about 20 shapes recoloured, including the Mythic prizes
The rarest finds share the exact same model. Dawn Star, Galaxy Soul and Arctic Nova are one star on one gold base. Dusk Sovereign and Solar Crown are one crown. Eight cluster crystals share one fan of points. A collection game relies on each find looking like a new thing, and here the last places give the same trophy in a new colour.
Evidence: I compared outlines at 48px. arctic-nova, dawn-star and galaxy-soul overlap 100%. dusk-sovereign and solar-crown 99%, honey-calcite and magma-garnet 99%, gilt-calcite and lilac-cluster 98%, diamond-needle and emerald-spire 98% (pulsar-crystal 92%), desert-rose and golden-citrine 98%, boreal-opal and milky-opal 98% (violet-geode 94%), chalk-quartz and moon-quartz 95%. See crystals1.png and crystals2.png in the audit/art folder.
Files: src/assets/crystal/*.webp, src/assets/crystal/hero/*.webp, src/data/catalog.ts (12 shape names shared across 48 crystals), art/crystals.py
Fix: Re-model all eight Mythics first, each as its own sculpture: Galaxy Soul a spiral galaxy held in a glass orb, Arctic Nova an exploding snowflake, Dawn Star a sunrise fan of rays, Solar Crown a sun disc with flames, Dusk Sovereign a violet eclipse ring, Infernal Core a cracked molten heart, Oasis Heart a heart with a palm frond and pool, Sovereign Prism a sceptre. Then split the clusters by material and habit: desert-rose as petal blades, gilt-calcite as stepped cubes, moon-quartz as a crescent, honey-calcite as a dripping comb.

## [4] The stage is drawn soft under a razor-sharp HUD
The canvas is capped at 1.75 pixels per CSS pixel on a 3x iPhone, about a third of the available pixels. The buttons round it are drawn at full sharpness, so the rock and room look slightly out of focus next to the plate, chest and meter. The source art also could not fill a sharper canvas.
Evidence: src/render/quality.ts: STEPS = [1.75, 1.5, 1.25], used at src/main.ts:85. My run measured a canvas 683px wide for 390 CSS px. z1.png and cmp.png show the soft rock and wall. Source sizes: wall-*.webp is 760x475 stretched to about 285 CSS px tall (855 device px at 3x), bench-*.webp is 600x394, and the opaque rock inside 1-common.webp is only 405px wide for about 210 CSS px on screen (630 device px at 3x).
Files: src/render/quality.ts, src/main.ts:85, src/assets/workshop/wall-*.webp, src/assets/workshop/bench-*.webp, src/assets/geode/*.webp
Fix: Put the still room on its own canvas behind the action, drawn once at 2.5x and never repainted. Keep only the rock, hammer and effects on the moving canvas at 2x to 2.25x, stepping down as today. Re-render rocks at 768 or 1024px and rooms at about 1200px wide, loading only the current place's set. Measure frame time on a phone before raising the cap, because this player dislikes lag.

## [4] The era art the player earns is hidden
The six rooms are distinct as files, but in play the wall is hidden by the rock, the place plate and four or five floating buttons. The shelf (books, brass clock, candelabra, crystal goblets) hangs directly behind the rock and never shows. The window has the Deep Dig button on it, and the lamp is cut by the Vault button. What the player sees change is the bench colour and a sliver of lamp, so a new room barely feels like a reward.
Evidence: c_era.png: no shelf item is visible in any of the six eras, including the whole pegboard of shelf-2.webp. The shelf starts at geode.x - r*0.14, behind the rock, in src/render/background.ts (stageGeo). By eye from the crops, only two side slivers of wall remain clear.
Files: src/render/background.ts (stageGeo), src/ui/hud.ts, src/assets/workshop/shelf-*.webp, src/assets/workshop/window-*.webp
Fix: Compose for the holes in the interface. The clear areas are the two vertical strips at x 70 to 100 and x 290 to 320, the floor corners, and the band just above the bench. Move the shelf's hero items into tall props standing on the bench at left and right. Move the window up and behind the rock so its light frames the rock like a halo. Merge Chest and Deep Dig into one smaller column so the left third of the scene can breathe.

## [4] Four of the eight rocks lean purple, and Epic paints the whole stage purple
Amethyst Grotto, Magma Rift, Royal Vault and Meteor Crater rocks all have large purple areas. Magma should be black and orange, and Royal should be white, gold and a jewel tone. The Epic dressing is purple too, so 4-epic is purple on purple and barely reads as special. When an Epic waits, the whole room turns mauve, and the Epic break fills the frame with violet. The player has said they dislike purple overuse.
Evidence: Share of clearly purple pixels in the rock renders: 4-common 92%, 8-common 60%, 6-common 53%, 7-common 30%. See geodes.png. k-epic.png and tour/mid/14-break-EPIC-a.png show the full purple wash.
Files: src/assets/geode/4-*.webp, 6-*.webp, 7-*.webp, 8-*.webp, src/render/fxReveal.ts, src/render/rarity.ts, art/geodes.py
Fix: Re-texture 6 as jet-black glass with orange and yellow lava and no violet, 7 as white marble or royal blue enamel with gold bands, and 8 as charcoal iron with teal and green star-glow. Leave purple to place 4 only. Give the Epic aura a magenta-to-gold rim against a dark teal room instead of a purple room tint, and make 4-epic's crystals pink-white so they separate from the stone.

## [4] The map is low resolution, crowded and out of register
The backdrop is one 720x1600 picture stretched over the whole scrolling world. On screen its mesas and trees have visible stair-step edges, right behind smooth high-quality islands. The biomes do not line up: Basalt Cliffs floats over orange canyon. Only one island is fully visible, the card cuts off its underside, the location pin is half buried behind the YOU ARE HERE tag, and the rock thumbnail is sliced by the card.
Evidence: m-map.png in the audit/art folder, and tour/mid/02-map.png where the pin and rock are cut the same way. The stretch is 'center top / cover' in src/ui/map.css:24. bd.png is the raw crop, showing blocky repeated stamps on noisy blurred paint.
Files: src/assets/map/backdrop.webp, src/ui/map.css:24, src/ui/sheetMap.ts, art/map_backdrop.py
Fix: Render eight biome strips at 1080px wide, one per stop, with soft blended seams, and attach each strip to its own stop so they always align. Replace the stamped mesas and trees with real modelled ground seen from the same camera as the islands, plus a thin drifting cloud layer. Make the info card a compact bottom sheet so two or three islands and the winding road are visible at once. Put the pin on top of the island, bobbing, and drop the loose rock thumbnail.

## [3] The rocks do not belong to the scene
Every rock hovers on a pointed underside above a flat red or green disc, with a grey smudge for a shadow. The modelled stand (plinth-*.webp, with gems round its rim) is squashed so flat that it reads as a rug. The rock takes no colour from the room. The sparrow hangs in mid-air beside the buddy's antenna.
Evidence: z1.png (Riverbank) shows the gap between rock and mat, and the bird floating over the bench. plinth() in src/render/bgBench.ts squeezes the stand to between 8 and 34px tall, and the contact shadows sit at gy + r*0.86.
Files: src/render/bgBench.ts (plinth, paintBench), src/assets/workshop/plinth-*.webp, src/render/bgCritters.ts, art/geodes.py
Fix: Seat the rock in a real holder: a claw ring, cushion or cut cradle whose front rim is drawn over the bottom 8 to 10% of the stone. Tighten the contact shadow to a dark, narrow core. Tint the lower third of the rock with the stand's colour. Land the sparrow on the hammer handle, the shelf or the buddy's head and give it a contact shadow.

## [3] The first title screen has no game name and black bars
Every launch opens on a landscape with TAP TO BEGIN, no logo, and black bars top and bottom that waste about 12% of the screen. The text sits across busy clouds at low contrast. The round gem button is flat line art in a different style from everything else. The lower half is murky brown-green hillside with a small cabin in the corner, so there is no focal point.
Evidence: t0 to t6.png and title.png in the audit/art folder. i0.png and i1.png show the bars continuing through the intro for a returning player.
Files: src/intro/*, src/assets/intro/mtn-mid.webp, src/assets/intro/mtn-near.webp, src/assets/intro/ground.webp, src/assets/intro/cabin.webp
Fix: Put the finished GEODE CRACK logo on this screen from the first frame. Drop the bars, or show them only during the cut scene. Centre the cabin larger, with a lit path and crystal glow in the foreground, and darken the sky behind the text. Replace the line-art gem with the rendered one. Returning players should go straight to the logo and PLAY.

## [3] The title's hero crystal is the crudest object on the best screen
The floating crystal under the logo is a flat cyan shape with two or three plain facets. Behind it are solid white and yellow jagged cut-outs that look like missing textures. The same cut-outs drift round the screen as chips. It sits between two rich, detailed geode halves and beneath an excellent logo. The logo's side crystals also run off both screen edges and collide with the shelf ornament.
Evidence: cmp.png right half, and i3 to i8.png in the audit/art folder.
Files: src/assets/intro/heart.webp, src/assets/intro/chip.webp, src/assets/intro/logo-a.webp, src/assets/intro/logo-b.webp, art/intro.py
Fix: Re-render the heart crystal at 768px with internal facets, refraction, a bright core and a gold setting, as good as crystal/hero. Replace the white cut-outs with three or four real small crystals. Scale the logo to about 92% so its side crystals stay on screen, and move the shelf ornament away.

## [3] Crystals carry odd pink, yellow and purple patches that look like texture faults
Flat opaque blotches sit on facets with no relation to the light. Chalk Quartz has pink squares and a bright violet side crystal, Smoky Quartz has lemon patches, Ember Flint has two yellow blocks, and Cryo Sapphire has a pale slab. Chalk Quartz also looks like a blue sapphire, and Ember Flint reads as a Christmas tree. These are among the first crystals the player sees, blown up to half the stage.
Evidence: crystals1.png and crystals2.png. Chalk Quartz at full stage size is in k-b2.png and k-b3.png.
Files: src/assets/crystal/chalk-quartz.webp, moon-quartz.webp, glacier-quartz.webp, smoky-quartz.webp, ember-flint.webp, imperial-topaz.webp, charred-glass.webp, jade-leaf.webp, dust-fragment.webp, art/crystals.py
Fix: Remove the random per-facet colour. Shade each crystal as one mineral: a deep base colour, a lighter tip, one broad soft highlight, inner glow and thin bright edges. Only opals should shift hue. Make chalk milky white, smoky brown-black and translucent, and flint a knapped leaf blade.

## [3] Commons fill the frame while Mythics shrink inside their stands
Rarity should be readable from size and silhouette. Golden Citrine and Chalk Quartz fill about 80% of the picture. Arctic Nova, Galaxy Soul and Oasis Heart are small gems, about 40 to 45% of the height, sitting in a large gold horned base. In the crystal case and on the stage, the rarest find shows the least crystal.
Evidence: Compare golden-citrine, desert-rose and emerald-spire with arctic-nova, galaxy-soul and oasis-heart in crystals1.png and crystals2.png. tour/mid/14-break-MYTHIC-b.png shows the gold base dominating the reveal.
Files: src/assets/crystal/*.webp, src/assets/crystal/hero/*.webp, art/crystals.py, src/render/fxShowcase.ts
Fix: Cut the base to at most 20% of the picture height at every rarity. Scale the crystal so commons use about 60% of the frame, rares 70%, epics 80% and Mythics 95%, with floating parts breaking out of the frame. Show Mythics on stage 25 to 30% larger than commons, with slow rotation glints and a cast light in their own colour.

## [3] Rarity dressing is the same sticker on every rock
All eight Rares wear the same blue corner clusters, the same hole and the same horizontal zigzag. All Epics share one purple set, all Mythics one rainbow set, and all eight golden rocks are nearly the same gold lump. The bright zigzag on Rares looks like a heart-rate line, not a crack. On hot or dark rocks it clashes: blue ice on Magma Rift.
Evidence: geodes.png columns rare, epic, mythic and golden. place6.png shows the blue zigzag and crystals on the lava rock.
Files: src/assets/geode/*-rare.webp, *-epic.webp, *-mythic.webp, *-golden.webp, art/geodes.py
Fix: Keep the rarity colour as the glow and rim, but grow the dressing out of the place: ice spears for Frozen, molten spikes for Magma, jade fans for Sandstone, crowned gold filigree for Royal. Vary the hole's position and size per place. Replace the zigzag with thin branching cracks that follow the rock's surface and taper.

## [2] Small flat marks and the washed-out buddy break the rendered look
The buddy's work mark on the rock is a flat dark hexagon with black lines, which looks like a rendering error on a Mythic. The first buddy is over-lit: pale face, white glare and a faint grey outline, while the hammer beside it has a crisp dark one. He is tucked in the corner with his feet almost on the meter.
Evidence: cmp.png left half: the dark hexagon at the rock's upper left, and the buddy next to the hammer. buddy_chest.png, 0-idle.
Files: src/render/bgChips.ts, src/assets/buddy/0-*.webp, art/buddies.py, art/rig.py
Fix: Make the mark a small glowing chisel bite in the stone's own colour with a warm core. Re-light the buddies with less front fill, a stronger rim and the same dark outline weight as the hammers. Render at 384px, and move the buddy about 14px in and 8px up so he stands on the bench.

## [2] Map islands have clipped edges and blown-out materials
8.webp has stars cut flat at the top edge, leaving small T shapes. 1.webp has waterfall foam made of plain white balls cut off at the bottom. 5.webp's snow is pure white with no form. The crystals on 1, 5 and 8 are flat, unlit blobs next to well-lit rock. The window scenes have the same problem: view-1 has a plain white disc for a sun, and view-5 has flat polygon crystals.
Evidence: map.png (tiles 1, 5 and 8) and workshop.png (the view row) in the audit/art folder.
Files: src/assets/map/1.webp, src/assets/map/5.webp, src/assets/map/8.webp, src/assets/workshop/view-1.webp, src/assets/workshop/view-5.webp, art/map_islands.py, art/workshops.py
Fix: Re-frame with an 8% safe margin. Give the snow blue shadow and sparkle. Swap the foam balls for a soft mist card. Use the same translucent crystal material as the main crystals. Render at 640px for 3x screens. Paint the window views with depth haze and real clouds.

## Idea: Travel moment when a new place opens
Why: Unlocking a place is the largest purchase in the game, and today it only swaps the rock texture. A real arrival gives the player something to save for.
How: On first arrival, lift the interface away for about 2.5 seconds. Slide the three scenery layers past at different speeds, sweep the place's key light across the stand, drop the first rock in with dust, stamp the place name, then bring the interface back. Let it be skipped with a tap and play it only once per place.

## Idea: Weather and light that change as you play
Why: Long sessions at one place look identical from the first crack to the thousandth. Slow change keeps the screen fresh without blocking play.
How: Give each place three light states (dawn, bright, dusk or storm) that crossfade every 40 cracks or so, with one matching light effect each: river mist, sea spray, blowing sand, crystal dust, snow, embers, gold flecks, falling stars. Bake the states as still pictures, so only about 12 particles are live.

## Idea: The room answers the break
Why: In the best casual games the whole scene reacts to a good hit, which makes each crack feel bigger.
How: On a Perfect or Jackpot, dim the scenery for about 120ms, then throw the crystal's colour on the walls and stand as one pre-made light sprite. Per place, the lava surges, icicles shake, palms bend or the grotto crystals ring and glow in turn. Scale it by rarity, so a Mythic lights every crystal in the scene.

## Idea: Mastery stars visibly restore the place
Why: Five stars on a plate is abstract. A scene that grows richer shows progress every second the player looks at it.
How: Each star adds one permanent, pre-rendered piece to that place's stage. For Riverbank: flowers, then a wooden bridge, a water wheel, a lantern string, and a golden statue at five stars. Show the same pieces on the map island, and preview the next one in the place sheet.

## Idea: A walk-in museum for the crystal collection
Why: The 48 finds sit as dark question-mark tiles in a sheet. A display room makes collecting feel like building something to show off.
How: Build one scrolling hall of eight alcoves, each lit in its place's colours, with six pedestals per alcove. Found crystals glow and cast coloured light on the wall; missing ones are carved outlines in the pedestal. Completing an alcove switches on its chandelier and mural. Tapping a crystal zooms to a large, slowly turning view.

## Idea: One art rulebook for every picture
Why: The game now mixes outlined icons, unoutlined renders, flat marks and painted rooms. A shared recipe is what makes a top-tier game look like one world.
How: Put it in art/rig.py so every script uses it: key light upper left and warm, cool rim on the right, one outline weight, one crystal material, saturation highest on the subject and lowest on the background, purple limited to Amethyst Grotto and Epic accents, 8% safe margin, output at 3x display size. Re-render in this order: stage scenery, rocks, Mythic crystals, map, buddies.

# audit:feel

On the player's screen (390x745) the hammer never visibly touches the rock: it winds up, flies behind the header and is gone for the hit and about 0.5 s after it. In a hammer game that is the biggest single fault. The break itself is loud, but it runs in the wrong order: the coin counter fills before the crystal shows, and the big EPIC, MYTHIC and GOLDEN card arrives last and shows the crystal smaller. Over 28 real cracks I saw six crystals, always in the same pose with the same shell halves and the same white star, and nothing on screen changed between streak x9 and x28. Gold Fever, the reward for 20 cracks, lasted three cracks. The timing target sits in the same spot from the first rock to the last place, so there is nothing to get better at.

## [5] The hammer is off screen at the moment it hits the rock
The wind-up reads well. Then the head swings up behind the header, only a bit of handle shows in the top right corner, and at contact there is no hammer at all. It stays gone through the hold and recoil and reappears at the right about 0.5 s later. The player sees a rock crack by itself under a cartoon star. On an 844px tall screen the head is on stage, but it is white, faint and half behind the header and VAULT button, and the impact star floats above the squashed rock.
Evidence: Frame strips in /tmp/claude-0/s/834942362517/scratchpad/v7/audit/coreloop/: finecrop.png f07-f14 (17 ms steps, 745px), common.png f02-f10, tall.png f08-f14 (844px). Geometry run from the real code at 390x745: stage top y=118, head centre at contact about y=80, recoil head about y=-10. Cause: src/shared/layout.ts computeStage puts impact at gy - r*0.84, and src/render/hammerSwing.ts:29 HIT_ANGLE -1.29 lays the head above that point.
Files: src/render/hammerSwing.ts, src/shared/layout.ts, src/render/renderer.ts, src/vault/skinArt.ts
Fix: Strike the upper right shoulder of the rock, not its crown. Set impact to about (gx + 0.55r, gy - 0.45r), HIT_ANGLE about -0.75, and clamp hit and recoil so the whole head stays at least 6px under stage.y. Keep the head opaque on contact with only a 40 ms white rim, and hold it in the rock for the full hit-stop. Then bounce it up 0.3r in full view. Move the star, sparks and first crack line to the same point. Add a unit test that head bounds for back, hit and recoil stay inside the stage at 390x745, 375x667 and 390x844, for every hammer and the biggest skin.

## [5] The coin counter pays out before the crystal is even seen
The HUD total starts climbing on the impact frame and is almost finished while the rock is still opening. The '+688' word and the flying coins come later and land on a number that has already moved. The reward is spoiled and the coins mean nothing. Gems do the same.
Evidence: common.png at 66 ms steps, balance 4,200: 4,582 at 0.2 s (rock still whole), 4,876 at 0.47 s, settled at 4,888 by 0.7 s. '+688' appears at about 0.93 s and coins leave the rock at about 1.0 s. Code: src/ui/hud.ts:606 rolls to s.coins every frame, while src/render/fxCelebrations.ts onPayout waits 0.75 s.
Files: src/ui/hud.ts, src/render/fxCelebrations.ts, src/render/vfx.ts, src/main.ts
Fix: For crack, sell and recut payouts, have the HUD hold back the paid amount and release it in shares as each coin arrives (vfx.onArrive already exists). Pop the coin pill and play a rising tick per coin, then snap to the true total on the last one. If the player taps on to the next rock, flush what is left in 0.15 s. Count the big '+688' up from 0 over 0.35 s so a jackpot feels different from a good hit.

## [5] The same break plays every time: two common crystals, one pose, one rock picture
About 78% of rocks at this level are common, and every place has only two common crystals. Each reveal uses the same framing, the same shell halves at the same angle, the same plate and the same large white star over the middle. After ten rocks the player has seen it all and starts skipping.
Evidence: t2.png (28 pictures over 30 cracks, engine's own rolls, place 2): Smoky Quartz 7 times, Golden Citrine 7, Amber Shard 3, Tiger Eye 2, Sun Topaz 2. Tiles r00, r01, r08 and r10 look the same apart from debris. Code: src/game/balance.ts rollSlot gives COMMON slot 0 or 1. src/assets/geode has one picture per place and rarity, plus one half.
Files: src/render/fxReveal.ts, src/render/fxBreak.ts, src/render/geodeRenderer.ts, src/render/geodeSprites.ts, src/game/balance.ts, src/data/catalog.ts
Fix: 1) Add 5 break styles chosen by rock seed and grade: clean halves, top pops off like a lid, shatter to rubble, slow peel, and a spin split for Jackpot only. 2) Vary each rock by seed: mirror, tilt +/-8 degrees, scale 0.9 to 1.12, slight hue shift, two or three silhouettes per place. 3) Give each crystal a rolled size and quality (Small, Fine, Huge, Flawless) that changes its drawn size, tilt and glow, shown on the plate with 'NEW BEST'. 4) Add two more commons and one more rare per place. 5) Remove the fixed white star, or tie it to Flawless finds only.

## [4] The big reveal comes last, repeats itself and shows the crystal smaller
For Epic, Mythic and Golden the crystal bursts out full size, sits there, and then the stage fades and a card shows the same crystal at roughly half the size. The EPIC! and MYTHIC! words were already shown when the rock landed. The Sell or Re-cut panel is on screen before the card even starts, so the peak is fighting a decision and its timer.
Evidence: mythic.png (100 ms steps): crystal full size at about 1.1 s (f11), choice panel at 1.2 s (f12), MYTHIC! card only at 2.3 s (f23) with a smaller crown, still up at 3.4 s. epic.png: crystal by f09, panel at f12, card f17-f26. src/render/fxCelebrations.ts showFind has delay 1.3 and life 1.7. src/game/engine.ts OFFER_REVEAL_SECONDS 0.9 starts the 7 s clock underneath it.
Files: src/render/fxCelebrations.ts, src/render/fxShowcase.ts, src/render/vfx.ts, src/game/engine.ts, src/render/fxReveal.ts
Fix: Make it one beat. During the hold, dim the room and drop the sound. On the break, the crystal itself flies toward the camera to about 1.25x its stage size with the rays and the word slamming in at 0.15 s, and the name at 0.5 s. It then settles onto the stand. Never redraw it smaller. Open the choice panel and start its clock only when that ends: about 1.3 s for Epic, 2.0 s for Mythic, and a tap can bring it forward.

## [4] The GOLDEN card covers the next rock while it is already live
The golden card lasts longer than the break. The next rock lands and the needle sweeps underneath the card for about a second. A player tapping in rhythm hits a rock they cannot see and can lose the streak. The card text is also printed over the find plate, and that plate calls a 1-in-80 golden rock 'COMMON' in grey.
Evidence: golden.png: phase is IDLE from f17 (1.7 s) while the card stays until f26, with the needle moving in f20-f26. f14-f17 show 'NEW CRYSTAL Golden Citrine' on top of 'COMMON Golden Citrine'. Card ends at 0.8 + 1.4 = 2.2 s (fxCelebrations.ts showFind), but SPLIT_TIME is 1.55 s (balance.ts).
Files: src/game/engine.ts, src/game/balance.ts, src/render/fxCelebrations.ts, src/render/fxReveal.ts
Fix: Give Golden and showcased finds a split length that covers the card (2.3 s), still skippable by tap, and have any spawn cancel a running card at once. Hide the plate while a card shows. For golden rocks use a gold plate reading 'GOLDEN x5 Golden Citrine'.

## [4] Gold Fever is over after about three cracks
20 cracks of charging buys 7 seconds that play exactly like normal: same needle, same single tap, wider green, 2x coins. Each rock costs about 1.7 to 2.3 s, so 3 or 4 rocks fit. The next rock drops over the '+1,380' word. The find plate flashes for about 0.2 s. It ends with a few twinkles and no total.
Evidence: thirty-crack log: fever cracks at t=94.8, 97.1 and 99.5 s, then normal pay again at 101.9 s. t2.png r26-r28 show the falling rock covering '+1,600'. fever.png f07-f09 plate flash, f10-f11 rock over the payout. src/game/balance.ts FEVER_DURATION 7, FEVER_SPLIT_TIME 0.5. fxCelebrations.ts 'fever-end' emits 7 twinkles.
Files: src/game/engine.ts, src/game/balance.ts, src/render/fxCelebrations.ts, src/render/renderer.ts, src/ui/dock.ts
Fix: Make it a different game for 8 s. No needle: every tap is a strike, small gold rocks pour in and need 1 to 3 taps, with a break time of about 0.15 s, so a player cracks 20 to 30 of them. Show a large running total at the top of the stage that never gets covered, and no find plates. The last second slows down for one giant gold rock. End with a 1.2 s 'FEVER TOTAL' count-up and best-ever mark. Set payout per small rock so the whole fever is worth about 8 normal cracks.

## [4] The timing test never changes, so there is no skill to grow
The green zone is always dead centre. Needle speed grows only 1.2 points per place, so the last place is about 23% faster than the first, while Power upgrades make the green wider. Playing well makes the game easier and duller. Only the volatile rock (1.35x speed) asks for anything new.
Evidence: src/game/balance.ts needleSpeed = 0.36 + 0.012 per place, perfectHalf grows to 0.15, gradeForNeedle always measures distance from 0.5. A simple script that taps near the centre scored 28 Perfects in a row (t2 log).
Files: src/game/balance.ts, src/game/engine.ts, src/game/timingBar.ts, src/shared/types.ts
Fix: Add a zone centre to Zones and vary it by rock, shown before the needle starts: off-centre on some rocks from place 2, two small greens on twin rocks, a slowly drifting green in later places, a shrinking green for Mega's last hit. Keep the first place plain. Always pay extra for the harder patterns (x1.25 to x2) and show that figure on the bar.

## [4] Nothing happens after streak x8, and one GOOD ends it
The bonus stops at x2 at 8 in a row. From x9 to x28 the badge, words, room and pay are identical. Then a single 'GOOD', which sounds like praise, resets everything with only a tiny 'Streak lost' under the word and a grey puff. There is no goal ahead and no drama in losing.
Evidence: t2.png r08-r29: the same yellow badge and 'Streak x2' for 20 rocks. src/game/balance.ts streakMult returns 2 from 8 (more only with Combo Master). src/game/engine.ts scoreStreak zeroes the streak on GOOD. fxCelebrations.ts 'streak-lost' only sets a note.
Files: src/game/balance.ts, src/game/engine.ts, src/render/fxCelebrations.ts, src/render/renderer.ts, src/ui/hud.ts
Fix: Build a ladder at 5, 10, 15, 20, 30 and 50. Each step gives a small prize (gems, a key, a guaranteed Rare next rock) and a visible change: hammer on fire, then blue fire, then white. Show the next step on the badge as a filling ring ('x15: +1 key'). Make GOOD drop the streak by one step and only MISS end it. On a loss, crack the badge and drop it off the screen with the count reached and the best ever.

## [4] Grade and payout words are small, pale and jammed against the header
JACKPOT!, PERFECT! and +688 sit in a thin band at the very top of the stage, about 26px tall. The fill is cream to tan over a bright scene, the header trim and its gem ornament touch the letters, and crystal tips and rubble pass behind them. The player's eye is on the rock and the bar, so the best words in the game go by unread.
Evidence: hi.png (2x crop): f02 'JACKPOT!' under the trim gem with the star cutting into it, f14 and f18 '+688' in pale tan against crystals. Same in c_big.png and fever.png. src/shared/layout.ts news band is 46px at stage top. fxCelebrations.ts sizes are 34 to 45.
Files: src/shared/layout.ts, src/render/fxHeadline.ts, src/render/fxCelebrations.ts
Fix: Put the grade word across the upper third of the rock at impact, 1.6x bigger for PERFECT and 2x for JACKPOT, with solid saturated fill (green, hot orange) and a 5px dark outline. It should slam in from 1.8x scale in 80 ms and be gone by 0.45 s, before the crystal rises. Put the payout just above the find plate, at the crystal's foot where the coins start. Leave the top band for the place name only.

## [3] '+1 key' and '+3 keys' print over the crystal and the streak badge
Every key payout drops yellow text on the right half of the stage, over the crystal and touching or covering the STREAK badge. It happens on Rare, Epic and Mythic finds, exactly when the player is looking there.
Evidence: rare.png f03-f13 and f18-f20, epic.png f02-f04 and f08 on, mythic.png f03 on. (How long it stays in my strips is a side effect of my slowed clock; the position is real.) src/vault/uiEntry.ts arrive(): floatLabel at to.x - 84, to.y + 62, which is where the streak badge sits.
Files: src/vault/uiEntry.ts, src/ui/hud.ts
Fix: Drop the floating words on the main stage. Fly the key icons to the VAULT button and flip its count with a '+3' bubble inside the button's own badge. Hold them until the coins have landed so there is one reward at a time.

## [3] A Mega rock is a normal rock with two straps
Every tenth rock should be an event. It is drawn at the same size, lands with one ring and no big announcement in what I saw, and each hit shows the same JACKPOT! word with a tiny '2 more!'. The place name plate even returns between hits.
Evidence: mega.png and t2.png r04, r05, r18, r19 beside normal rocks: same radius. src/render/renderer.ts:344 sets o.r = stage.geode.r for every rock. HIT_RECOVER_TIME is 0.2 s with no change of camera or bar.
Files: src/render/renderer.ts, src/render/geodeRenderer.ts, src/render/fxCelebrations.ts, src/game/engine.ts, src/shared/layout.ts
Fix: Draw it 1.25x bigger with a slam landing (dust, buddies jump, room shakes) and hide the place plate and side buttons while it is up. Show 3 large hit pips under the rock. Each hit knocks a real slab off and the light inside grows, the hit sound steps up in pitch, and the last hit gets 0.25 s of slow motion before a coin fountain of its own.

## [3] Finds are never a surprise: the rock names its rarity before the hit
RARE!, EPIC! and MYTHIC! appear as the rock lands, with matching spikes and glow. By the time the player swings, the only unknown is which of one or two crystals is inside. Commons get 0.06 s of strain, so four of five breaks have no suspense either.
Evidence: rare.png f00, epic.png f00 and mythic.png f00 show the word before the tap. fxCelebrations.ts FLOURISH, fxReveal.ts splitHold (COMMON 0.06 s), engine.ts makeGeode isTeaser = rarity !== 'COMMON'.
Files: src/game/engine.ts, src/render/fxCelebrations.ts, src/render/fxReveal.ts, src/render/geodeRenderer.ts, src/audio/cues.ts
Fix: Keep the shown teasers, but let about 1 crack in 12 jump up a rarity as it breaks. The seam starts white, the rock shudders, then the light steps to blue, purple, gold with a rising note at each step. Perfect and Jackpot raise that chance a little so timing matters. Take the odds from the existing Rare and Epic share so income stays level. Say it on screen: 'UPGRADED!'.

## [3] Twin rock hides its second crystal
The rule says two crystals inside, but the second one is small, up in the right corner, partly behind the VAULT button, and later behind the streak badge and hammer. The plate names only the first crystal.
Evidence: traits.png row 3, f04-f06: Golden Citrine under the VAULT button, plate reads only 'COMMON Smoky Quartz'.
Files: src/render/fxReveal.ts, src/render/geodeRenderer.ts
Fix: For twin rocks place both crystals side by side at gx -/+ 0.5r at equal size, each on its own half of the shell. Split the plate into two names with their rarity colours, and show the two payouts joining into one total.

## [3] Epic breaks flood the whole stage purple
The room, rays, flash, stand, rim light and card all turn purple for 3 seconds or more. On a hot streak it mixes with the red room into hot pink. The player has said purple is overused, and an amber crystal gets lost in it.
Evidence: epic.png f03-f27 and t2.png r11 and r16 (purple over red). fxReveal.ts drawRevealDim uses the rarity room picture, fxCelebrations.ts SHOW_LOOK.EPIC glow #C86BFF.
Files: src/render/fxReveal.ts, src/render/fxCelebrations.ts, src/shared/theme.ts, src/render/fxAtmosphere.ts
Fix: Darken the room to deep navy for Epic and take the ray colour from the crystal itself (amber for Sun Topaz). Keep purple to the small rarity badge and a thin rim. Fade the streak's red mood to zero while any Epic or better find is on screen.

## [3] Re-cut is the same flat dial every time, and the result barely shows
The offer is a large teal box that hides the upgrade cards and CRACK, and the exciting choice is the paler button, white text on light teal: '2.5x or half'. The dial always has the same speed and same size green. After the stop, the crystal does not change, the word CHIPPED is grey, and the amount lost or won is not next to it.
Evidence: rc.png: rc_offer, rc_dial, rc_res (crystal identical before and after, HUD already at 5,195 while no figure is on stage). src/game/balance.ts RECUT_DIAL_SPEED 3.0, RECUT_WINDOW 1.1, RECUT_WIN_MULT 2.5, all constant.
Files: src/ui/dock.ts, src/ui/chrome.css, src/game/balance.ts, src/game/engine.ts, src/game/timingBar.ts, src/render/fxCelebrations.ts
Fix: Show the real stakes on the button: 'RE-CUT: win 4,970 / lose 995', in the strongest colour with a gentle pulse. Make it push-your-luck: after a win offer Bank or Cut again with a smaller green and a faster dial, up to 3 cuts. A win visibly cuts the crystal (facets sharpen, glow grows, bigger size). A miss chips a corner off and shows '-995' where the value was.

## [2] No vibration at all on iPhone
All haptics go through navigator.vibrate, which Safari and app web views on iPhone do not offer. The strike has only sound and picture to carry it, and nothing if the phone is muted.
Evidence: src/audio/sound.ts buzz() returns early when nav.vibrate is missing. sheetSettings.ts:87 hides the toggle for the same reason. Not tested on a real iPhone.
Files: src/audio/sound.ts, src/ui/dock.ts, src/ui/sheetSettings.ts
Fix: Try the hidden switch control (<input type=checkbox switch>, toggled from the CRACK tap), which gives a light tick on recent iOS versions, and test it on the player's phone before relying on it. Either way make the button carry the hit: on impact, not on tap, kick the whole dock down 4px and back in 120 ms, scaled by grade.

## Idea: Fever frenzy
Why: The strongest reward in the loop should feel nothing like normal play. Tapping as fast as you can keeps the player active and gives them a score to beat.
How: Replace the needle with free tapping for 8 s. Small gold rocks tumble in three lanes, tap a rock directly to smash it, with chains for speed. Finish on one giant rock, a FEVER TOTAL count-up and a saved best. Reuse the golden rock art and the coin arrival code.

## Idea: Hot streak ladder with prizes
Why: There is no reason to care about crack 9 to 50 in a streak. A visible next prize makes 'one more rock' automatic.
How: Steps at 5, 10, 15, 20, 30 and 50 with gems, keys, a sure Rare and a Golden rock at 50. Show the ring and next prize on the badge, change the hammer flames per step, and keep the best streak on the profile.

## Idea: Crystal size and quality records
Why: Repeats are most of what the player sees, and today a tenth Smoky Quartz is worth nothing emotionally. A rolled size gives every rock a chance of a personal best.
How: Roll a weight and quality per crack, draw the crystal 0.85x to 1.3x by it, and show '412 g, Flawless' on the plate. Store the best per crystal, show it in the Crystals sheet, and add a small coin bonus and a NEW BEST stamp.

## Idea: Rarity jump on the break
Why: The best gacha reveals change colour mid-animation. It puts suspense back into common rocks, which are four out of five cracks.
How: During the hold, step the seam light white, blue, purple, gold with a rising tone and a harder shake at each step. Roll it in finalImpact so saves and odds stay correct. Fund it from existing rarity odds.

## Idea: Weak points on big rocks
Why: All the action happens on a thin bar at the bottom while the best art is above it. Aiming at the rock itself adds a second kind of play.
How: On Mega and Armored rocks, after the first timed hit show 2 or 3 glowing cracks on the rock for 1.2 s. Tapping each one knocks a slab off and adds to the payout. Missing them costs nothing but the bonus, so it stays friendly.

## Idea: A special event rock per place
Why: The four traits are shared by every place, so a new place changes the picture and not the play.
How: Give each place one signature rock with its own rule and break: lava rock that needs a hit before it cools, ice rock that slides the green, a clockwork rock with a rotating shield. Show it on the map as a reason to unlock, with its own crystal to collect.

# audit:layout

The panels are mostly well sized: the DOM audit found no sideways text overflow and no unlisted tap target under 44px. The most-watched pixels in the game are broken, though. The payout number and the PERFECT/JACKPOT/RARE words are drawn under the header's hanging gem on every crack. The words on every green button (Learn, Collect, Continue, UPGRADE) sit on near-white gloss at about 1.1:1 to 1.5:1 contrast. Several smaller faults look plainly unfinished: the brown Claimed box, a Crystals card that stops at three quarters width, skill text buried under gate tags, and Dig text at 9px. Most fixes are one to three lines of CSS.

## [5] Coin payout and hit words are covered by the header's hanging gem on every crack
The brass bar's centre gem hangs 11px into the stage, exactly where the news band writes JACKPOT!, PERFECT!, RARE!, GOLD FEVER! and the coin payout. The gem hides the middle letters and the word tops press against the brass bar. The payout then lands on bright crystal tips, so the number the player just earned is the least readable thing on screen. The same gem also bites into the top of the place plate (Basalt Cliffs).
Evidence: /tmp/claude-0/s/834942362517/scratchpad/v7/audit/layout/c1.png (390x745, dpr 2): the gem sits over the K and P of JACKPOT!. In 320x568-rev/brk-RARE1.png the +857 payout has its first digit hidden. In 390x745-rev/brk-RARE1.png the gem sits on the comma of +1,370. Code: .topbar::after at bottom:-11px, 24px (src/ui/chrome.css:52-60); NEWS_TOP = 2 (src/shared/layout.ts:46).
Files: src/ui/chrome.css:52, src/shared/layout.ts:46-47, src/render/fxHeadline.ts, src/render/fxBanner.ts
Fix: Remove .topbar::after, or shrink it to 14px and seat it fully on the moulding (bottom:-4px). Raise NEWS_TOP from 2 to 8 so word tops clear the bar. Draw the coin payout on a dark plate (rgba(20,10,4,0.72), 14px radius, brass rim) so it reads over any crystal colour.

## [5] Green and teal buttons put cream text on near-white gloss
The shared .btn gloss is 62% white fading out at 45% height, so the first line of any two-line green button is cream on pale mint with only a 2px bottom shadow. Learn is close to invisible. UPGRADE, Re-cut it, Collect and Continue are washed out the same way. These are the most important buttons in the game.
Evidence: Cream #fff4dc measured against the actual Learn button pixels: 1.06:1 at the top, 1.27:1 at a quarter, 1.45:1 at a third, 2.4:1 in the lower half. See c6.png (Learn), 390x745-player/power.png (UPGRADE), 390x745-rev/roadclaim-b.png (Collect), 390x745-rev/recut-b.png (RE-CUT IT).
Files: src/styles.css:217-240 (.btn background) and :255 (.btn-green, .btn-violet, .btn-red, .btn-blue, .btn-slate); src/ui/skills.css:432-434; src/ui/upgrade.css:223
Fix: For the cream-text tones, cut the gloss to rgba(255,255,255,0.22) and darken --a (.btn-green --a:#2fcf7c, .btn-violet --a:#2aa79f). Give those labels text-shadow: var(--outline), as CRACK! already has. Keep the strong gloss only on gold and plate buttons, which have dark text.

## [5] Claimed mark on the Level Road is a brown box with unreadable green text
The Treasure Vault stylesheet has an unscoped .is-done rule that paints a brown gradient on any element with that class. It hits .rd-state.is-done, giving a square brown box with dark green text on every claimed row. The same rule also hits the vault's own .vs-wanted.is-done card, whose pay text is the same dark green.
Evidence: c3.png and 390x745-player/road-s1.png. Text #0d7340 on the box measures about 1.3:1. Cause: src/vault/vault.css:249 '.is-remove, .is-done { background: ... }'. Colour set at src/ui/road.css:174.
Files: src/vault/vault.css:248-252, src/ui/road.css:171-174, src/vault/ui.ts:256
Fix: Scope the vault rules: .vs-btn.is-remove, .vo-btn.is-done, .vs-btn.is-wear, .vs-btn.is-craft, .vo-btn.is-again. On the road, replace the box with a jade pill (check icon plus 'Claimed' in cream on a --jade to --jade-deep gradient, height 24px, radius 12px) and dim the claimed card to 85% opacity.

## [4] Skill tree: gate tags cover the skill descriptions and the points counter is cut off
On normal phones the 'Artisan level 10' and 'Artisan level 20' tags sit on top of 'Repeats pay more' and 'Chests come sooner', slicing the lower half of the text. The tree does not fit above the detail panel, so the '4 points' gem and the Reset button are cut in half at 390x745 and gone at 375x667. At 375x667 the bottom row's descriptions are also hidden, with no sign that it scrolls.
Evidence: c2.png and 390x745-player/skills-s1.png; 375x667-player/skills.png. It lays out correctly only at 430x932, so the fault is the mid heights. The gate row is minmax(16px,1fr) and .sk-gate is min-height 16px for a 17px tag with a 3px ring.
Files: src/ui/skills.css:30-41 (.sk-grid rows), :193 (.sk-promise), :222-241 (.sk-gate, .sk-gatetag), :446-448 (short layout), :247 (.sk-points)
Fix: Make gate rows minmax(28px,1fr). Hide .sk-promise on locked nodes (the detail panel already explains them) and drop the per-node 'Level 10' chip, which repeats the gate tag. Apply the existing short layout up to about 800px shell height. Pin the points count and Reset in a fixed strip above the detail panel so they never scroll away.

## [4] Deep Dig text is 9 to 10.5px throughout
The rest of the UI holds an 11px floor, but the Dig does not. The Depths tab is worst: every reward and perk description is 9.2px, and these are the lines that explain why to go deeper. Locked rows are then darkened to 80% brightness on top.
Evidence: Measured at 390x745: .dg-miletext small 9.2px ('200 gems, 500 ore', 'Bosses take 50% more damage.'), .dg-floorno small 9px, .dg-ore small 9px, .dg-set small 9.2px, .dg-swings small and .dg-actions small 10.5px, .dg-perk 10px in landscape. See 390x745-rev/camp-depths.png.
Files: src/dig/dig.css:205, 231, 240, 420, 474, 541, 546, 592, 595 (.dg-miletext small needs its own size), 605, 644
Fix: Set .dg-miletext small and .dg-set small to 12px, and every other listed rule to at least 11px. Replace the brightness(0.8) filter on .dg-mile:not(.is-next) with a flat #d8cbb0 card, so text keeps full contrast and only the art is dimmed.

## [4] Crystals: the Wanted Today card stops at three quarters of the width
The first card on the Crystals screen is a button with display:flex and no width, so it shrinks to its text. It ends about 80px short of the grid below, leaving a bare teal hole to its right. It looks like a layout bug on the first thing seen, and its width will change with each day's crystal name.
Evidence: 390x745-player/shelf-s1.png (card ends at x=290, the tab row ends at x=374), 430x932-player/shelf.png (ends at 270 of 400 in the sheet), 375x667-player/shelf.png. It is full width only in landscape.
Files: src/ui/shelf.css:15 (#hud .mu-wanted)
Fix: Add width: calc(100% - 8px). Use the regained space for a progress line or a clear 'Go there' arrow, since the card is tappable.

## [3] The streak badge sits on top of the hammer
After the first good hit the Streak box appears at the right edge and covers the head of the hammer the player bought and equipped. It stays there for the whole streak, which is exactly when the player is doing well. On 320px phones the smaller pill still sits over the hammer.
Evidence: c8.png (390x745 dpr 2, top half): the STREAK box covers the right half of the hammer head and its gem. Also 390x745-rev/brk-RARE1.png and brk-RARE2.png, and 320x568-rev/brk-MYTHIC9.png.
Files: src/ui/chrome.css:362-398 (.streak), src/ui/hud.ts:155, src/shared/layout.ts (stage.hammer)
Fix: In portrait, use the compact one-line pill (flame and x3, about 24px tall) tucked directly under the VAULT label, and lower stage.hammer.pivot.y by about 24px when the shell is under 420px wide. Alternatively move the streak into the CRACK bar beside the fever count.

## [3] The Sell / Re-cut panel cuts off the tops of the menu icons and leaves red badges floating on its edge
When a great find appears, the choice panel ends too low: it slices the Map, Hammers, Skills, Crystals and Goals art along the top, while the 4 and ! badges ride on the panel's gold border. This is the biggest decision moment in the loop and it looks like a stacking mistake.
Evidence: c7.png (top strip), 390x745-rev/recut-b.png, 320x568-rev/recut-a.png. The .recut bottom inset is nav-h + gap + 2px, but its ring adds 5.5px and the nav art and dots rise about 8px above the keys.
Files: src/ui/chrome.css:520-533 (.recut), :1253 (.nav-btn .dot top:-8px)
Fix: Raise the bottom inset to calc(var(--nav-h) + var(--gap) + 16px + safe-area). There is about 60px of empty teal between the buttons and the timer to absorb it. While .recut.on, dim the nav row to 45% and hide its dots, since it is not the moment to open menus.

## [3] Locked hammers: dark name on a grey plate, and all of them faded
The hammers meant to make the player want gems have near-black names on a slate-grey plate, under art faded so much that Magnet, Guard and Fever look disabled rather than desirable. The price tag is the only crisp element.
Evidence: c7.png (bottom strip) and 390x745-player/shop-s2.png. The name colour #2e160b measures 4.9:1 on the light end of the plate and 2.5:1 on the dark end (#4d5f63).
Files: src/ui/shop.css:92-93 (#hud .fg-card.is-locked b)
Fix: Use cream text (#fff4dc) with a dark outline on the locked plate. Raise the locked art to about 85% opacity with full colour, and leave the padlock to say 'locked'. Give a card a gold rim and a small gem progress bar when the player has 60% or more of its price.

## [3] Quest reward numbers are pressed onto the bottom edge of their tile
On the two smaller quest cards the reward tile is 46px tall but holds a 30px icon plus a 14px number, so the number touches the gold border and the comma of 4,000 overlaps it. The tile is about 170px wide with empty space either side.
Evidence: c6.png (lower half), 390x745-player/goals-s1.png, and the same at 320, 375 and 430 widths.
Files: src/ui/goals.css:21-23, :54 (.is-side .gq-loot, .gq-prize)
Fix: For .is-side, set .gq-prize { flex-direction: row; gap: 6px } with b at 19px and var(--outline). Reward and amount then sit on one centred line with 8px of air above and below.

## [3] Deep Dig: switching tabs keeps the old scroll position
drawCamp restores the previous scrollTop on every redraw, including when the tab changes. If the player scrolls down in Depths and taps Relics, the tab opens part way down with its intro text sliced off. List cards at the bottom are also cut on a hard straight line above the perk strip, with no fade.
Evidence: src/dig/ui.ts:926-941 (const at = old?.scrollTop, then set on the new body). In 390x745-rev/camp-relics.png the tab opens with only the last word 'it.' of its intro visible. Hard cut: 390x745-rev/camp.png, the Rope card.
Files: src/dig/ui.ts:926-941, src/dig/uiCamp.ts:50-62, src/dig/dig.css (.dg-body)
Fix: Remember scrollTop per tab key, or reset it to 0 when state.tab changes, and restore it only for a redraw of the same tab. Add a 14px mask-image fade to the bottom of .dg-body.

## [2] Upgrade screen: You and Next tags overlap the text under them
In the 'Maximum by artisan level' grid, the You tag clips the top of 'Artisan 5' and the Next tag clips 'Artisan 10'. In the same grid the infinity sign for Artisan 40 falls back to another font, so it is thin and half the size of the other numbers.
Evidence: c5.png (390x745 dpr 2) and 390x745-player/power-s9.png; same at 320x568-player/power-s9.png. The tag is position:absolute; top:-8px on a tile with about 4px of top padding (src/ui/upgrade.css:209). The symbol is set in src/ui/sheetUpgrade.ts:330.
Files: src/ui/upgrade.css:209-214, src/ui/sheetUpgrade.ts:324-333
Fix: Move the tag to top:-12px and give tagged tiles padding-top: 10px, or put it in the top-right corner like the check mark. Replace the infinity sign with 'No limit' at 14px in the display font.

## [2] Dig floor: the tip's '1 of 3' tag covers the exit button, and the two bottom buttons read as mismatched
The coach card's step tag overlaps the lower edge of the round X button. Below the board, Bank haul (black on beige) looks usable beside the ghosted Go deeper (pale grey on grey green), though both are locked, and both repeat 'FIND THE STAIRS FIRST'. In landscape that line runs past both button edges.
Evidence: c7.png (third and fourth strips), 390x745-rev/dig-a.png, 844x390-rev/dig-a.png.
Files: src/dig/dig.css:417-422 (.dg-actions), src/dig/ui.ts:68 and :101-102
Fix: Put the step tag at the right end of the coach card. Until stairs are found, replace both buttons with one full-width dark plate, 'Find the stairs' with a stairs icon, then animate the two real choices in. That also makes the choice feel like an event.

## [2] Level-up toast wraps to two lines and loses its title under the header on small phones
At 320px wide, 'Tap your level badge for the reward' wraps, the chip grows taller than the 42px news band, and the title LEVEL 6! slides behind the brass bar. The celebration line is the part that gets lost.
Evidence: 320x568-rev/level-b.png: the title is cut in half at the header edge. The audit measured its text at 10px (src/ui/chrome.css:1347). It fits in landscape.
Files: src/ui/chrome.css:485-514 (.toast, .toast-body), :1347; src/ui/hud.ts:371-375
Fix: Shorten the text to 'Tap your badge to claim', add white-space: nowrap with font-size clamp(12px, 3.6cqw, 13.5px), and anchor the toast to the top of the band (align-items: flex-start) so any overflow goes down, not up.

## [2] Header is packed edge to edge and the red ! badge touches the screen corner
At 390px the coin and gem pills touch with no gap, and the reward bar and Claim button sit directly under them. The red ! covers the upper left of the rank medal, sits 1 to 2px from the corner, and is trimmed each time it pulses. Rounded phone corners and the host app's frame make that worse.
Evidence: c1.png rows 1 and 2: the pill rims meet, and the badge's left edge is cut in the second row. .artisan .dot is left:-5px; top:-5px inside 9px and 7px padding, with a 1.18 scale pulse.
Files: src/ui/chrome.css:21-41 (.topbar), :136 (.artisan .dot), src/styles.css:212 (throb)
Fix: Move the badge to the right side of the medal (right:-3px; top:-2px), where it has room and does not cover the art. Set the topbar column gap to 14px and shrink the pill rings by 1px so the two currencies read as separate.

## [2] Landscape wastes a quarter of the screen
At 844x390 the game is capped at 640px wide, leaving 102px of flat brown on each side. Inside it, the upgrade screens have an empty left half under the hero and a sticky buy bar taking a quarter of the height. The five menu keys sit 3 over 2 with a hole. On an Epic find the word EPIC! runs into the Vault and Streak buttons.
Evidence: 844x390-player/main.png, power.png and buddy.png; 844x390-rev/recut-a.png (EPIC! touching the Vault button).
Files: src/styles.css:93-95 (#shell width min(100%, 640px)), src/ui/upgrade.css (landscape query), src/ui/chrome.css:1355-1440, src/render/fxHeadline.ts
Fix: Raise the cap to min(100%, 800px). In landscape, put the buy button in the empty left column under the hero so the numbers get full height. Give the fifth nav key a double-width slot. Clamp showcase words to stage width minus 80px on the right.

## Idea: Automated layout gate in the test suite
Why: The brown Claimed box, the 9px Dig text and the text under gate tags all passed earlier reviews by eye. An automatic check would stop them coming back while many agents edit CSS in parallel.
How: Port /tmp/claude-0/s/834942362517/scratchpad/v7/audit/layout/audit.js into tests/e2e. For each screen at 320x568, 375x667, 390x745, 430x932 and 844x390, fail on text under 11px, text clipped by a parent, overlapping visible text, and tap targets under 43px. It ran a 13-screen tour in about 40 to 60 seconds per size.

## Idea: Scope every state class to its component
Why: Global rules such as .is-done, .is-wear, .is-remove, .is-craft and .is-again in the vault stylesheet leak into every other screen, and any new screen can inherit a random background.
How: Add a unit test that scans src/**/*.css and fails on any selector that is only a state class (^\.is-[a-z-]+$). Fix the five in src/vault/vault.css:248-252 by prefixing .vs-btn or .vo-btn.

## Idea: Give the payout its own reserved plate
Why: The coin number is the reward for every tap, yet it shares one 46px band with the place plate, rarity words, streak text, toasts and fever banners, and today it is the hardest to read.
How: Pop the payout from the timing meter where the hit landed: a dark brass-rimmed plate counting up, 28px digits, then flying to the coin pill. Leave the top band for rarity and hit words only.

## Idea: One 'locked but reachable' style
Why: Unavailable things look different on each screen: grey slate Claim, beige '3 to go', faded Open 10 at 2.6:1, ghosted Go deeper, grey hammer plates. They read as broken rather than as targets.
How: Define one .btn-wait style: dark teal inset well, cream text, and a gold fill showing progress to the goal (3 of 10 keys, 145 of 250 gems, 40 of 60 cracks). Use it for the vault Open 10, chest Open, shelf Claim, quest 'to go' and hammer prices. Every locked button then becomes a progress bar.
