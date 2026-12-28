# Round 3: six fresh players

Commit 01721f4. The owners and the names of the findings are at the top; the reports follow as they were written.

A finding is named by its report and its number there: **art** (Art director), **motion**, **wish** (the one who asked, F1 to F6), **end** (player near the end, F1 to F7), **new** (Newcomer), **back** (Returning player, R1 to R7).

| Branch | Findings, in this order |
|---|---|
| `claude/v8-play` | new 1, new 2, back R3, new 3 |
| `claude/v8-late` | wish F1, end F5, end F6 |
| `claude/v8-smooth` | strike paint (order of round 2), motion 1, motion 2 |
| `claude/v8-upgrades` | back R2, back R4, back R5, motion 6, end F3, motion 9, motion 5, art 10 |
| `claude/v8-menus` | motion 3, wish F4, wish F3 with back R6, wish F2, end F4 |
| `claude/v8-skins-a` | end F1, end F2, art 6, wish F5 |
| `claude/v8-vault` | art 3, end F7 |
| `claude/v8-duel` | back R1, art 5 |
| `claude/v8-break` | motion 4, art 9, new 8 |
| `claude/v8-buddy-home` | art 1 |
| `claude/v8-world` | art 2, art 7, the two small ones in moment.ts |
| `claude/v8-icons-lands` | art 4, art 8, back R7, new 9 |
| `claude/v8-moments` | new 5, new 7, motion 8, motion 10, new 10, new 6 |
| `claude/v8-journey` | motion 7, new 4 |

Decisions of the lead:
- wish F1: from place 6 on a Titan wakes his next stages at 300 and 900 rocks instead of 100 and 300. A stage that is awake already stays awake. No other window of the pacing tests moves.
- new 3: the test gets the buyer who buys whatever shines (aim 0.18, thrift 2) with a limit of 20 minutes to place 2; the price of place 2 comes down as far as that needs and no further. The player tested so far must not arrive before minute 8.
- wish F3 and back R6: the plus goes; a tap still opens the Hammers.
- end F4: only when every hammer has its third step: double coins for 20 rocks for 250 gems, three a day, in the foot of the Hammers page.
- wish F6 stays as it is: over ten hours keys are three times as rare as before.


## Art director

ROUND 3, ART DIRECTOR. Commit 01721f4, judged only, nothing changed or pushed.

1. VERDICT
The rendered art (Titans, buddies, hammers, skins, chests, rare openings) holds one style at a high level. What breaks it is leftover code-drawn art standing next to renders. The worst sits on the central rock in every buddy game: the chip marks look like orange spiders. A demanding player would wince there and at the flat red curtain. The Titans, the Primordial opening and the hatchings would bring them back tomorrow. Fix 1 to 4 first. All ten are "code drawing beside a render", "wrong backdrop" or "too dark", not weak models.

2. SCORES
- Title and intro film 9: rich, one light, clear Play.
- Bench 7: strong rock and hammer; drawn chip marks, busy left side late in the game.
- Rock breaks 8: Common, Epic, Mythic, Radiant clearly different.
- Journey, Places 7: good islands and cliffs, flat sky peaks.
- Level Road 8: readable, good objects.
- Hammers 9: truly 3D, clear shelf.
- Skills 8: clear, vivid; the three flat colour columns are the least wooden page.
- Crystals 9 full, 6 on a new save (lower half empty).
- Goals 8, Pass 8: Pass now has rendered prizes.
- Vault, Open 9; My skins 9 owned, 6 not owned.
- Openings: Common 8, Rare 6, Epic 9, Legendary 9, Celestial 8, Primordial 10.
- Buddies page 8, hatchings 9 (Mossy, Quill, Prism Fox, Atlas seen).
- Titan fights 9, card 8, hall 6.
- Deep Dig 8. Chest 9. Daily gift 8 (only the "Tomorrow" state seen).
- Small moments over the bench 6. New bench 4. New place picture 6. Prestige 7. Re-cut 8.
- Settings 7: tidy, lower half empty.

3. THE TEN WEAKEST, WORST FIRST
All at 390x745 unless said. "Full save" = late save plus all skins, buddies and crystals.

1) MUST. Bench, buddy chips on the rock.
Wrong: each chip is a flat orange polygon with a white lip and four bent, dark-edged lines. They read as spiders crawling over the rock; five or six at once late on, also over the gem belt.
Proof: full save, wait 6 s, dpr 3. Same at 320x568 and 430x932, and on the mid save.
Place: src/render/buddyProps.ts paintBite (257 on), drawn by src/render/bgChips.ts drawMarks (175 on).
Fix: delete the loop with the four legs. Make the hollow a rounded chip: dark warm inside, lit lip at the lower right only, no white ring, a small amber glint instead of the full orange fill. Lower the halo. Better: render three chip hollows as cells and use them in drawProp. Keep spots off the belt.

2) MUST. New bench, the curtain.
Wrong: a flat vector curtain with even stripes, a thick black outline and a yellow scalloped hem slides over the rendered stage and covers nearly all of it. It looks like another game.
Proof: forceReveal('era') on the mid save, about 0.9 s in.
Place: src/ui/scenes/moment.ts cloth() (129 to 150 on).
Fix: render one velvet cloth in Blender (soft folds, brass fringe, key light upper left, no outline) and slide it as one picture. If there is no time: drop the outline, blur the fold edges with gradients, use a brass fringe instead of the scallops.

3) MUST. Vault, opening a Rare. Reported as L8; basin and drops are now good, the ball is not.
Wrong: the river glass is an almost even blue blob. One white and two pinkish flat polygons float in it like cut paper, and the hammer inside is a grey-blue outline. Still weaker than the Common crate just before it.
Proof: forceRarity6('RARE'), Open 1, 1.7 s, dpr 3.
Place: src/assets/scene/rare_glass.webp (art/scene_front.py); src/vault/scenes/rare.ts stone(), which draws shade.white and shade.rim.
Fix: render the glass again without the mirrored light panels: rounded facets in three blues, one hard glint upper left, light at the lower right rim. Show the skin's own still inside, tinted blue at about 60 %, not a flat silhouette.

4) SHOULD. New place, the framed picture.
Wrong: a bright toy island with a thick outline is pasted on the dim bench backdrop. That backdrop is dark and empty in the middle on purpose, for the rock, so here it reads as a hole. Sandstone Canyon is mostly brown-black, and in Frozen Cavern a black jagged shape stands behind the island early on (this may be the passing Titan).
Proof: forceReveal('tier', level 3 and 8), 3.5 s; Frozen Cavern at 1.3 s.
Place: src/ui/scenes/place.ts, drawing of `back` (from about 118).
Fix: do not use place/N-back here. Fill with a lit sky gradient in the place's colour plus land/N_ground at full brightness below, island on top with a soft shadow.

5) SHOULD. Titans, the hall.
Wrong: every sleeping Titan is a pure black hole in a brown ring; six of eight on an early save. The guide keeps black for Primordial. Buddies already got the carved walnut look (L6), Titans did not. Black heads also stand in the bench bar and on the "A Titan sleeps here" chip.
Proof: early save, All Titans.
Place: src/titan/titan.css 379 (.th-head.is-dark .th-pic: brightness(0)); also 315 (.tt-face.is-dark).
Fix: use the walnut mask of the Buddies page: figure #2A1710, 1.5 px edge #D8924A upper left, two warm eyes.

6) SHOULD. My skins, not owned. Reported as W9; names and rarity colour are back, but the pictures are still too dark.
Wrong: the three Primordial skins are black on black at 30 % brightness. The most wanted things in the game cannot be made out; Epic at 50 % is muddy.
Proof: mid save, My skins, All, dpr 3.
Place: src/vault/vault.css 358, 362, 365.
Fix: .vc-pic at brightness .72 saturate .7 for all; Primordial .6 with a 2 px gold rim light. Show "not yours" by a small brass lock at the lower right, not by darkness.

7) SHOULD. Prestige, first second.
Wrong: the biggest moment opens on a drawn wall: flat boards, plain yellow bars and a flat tan star, with the rendered gold hoard in front.
Proof: forceReveal('prestige'), 1.0 s, dpr 3.
Place: src/ui/scenes/prestige.ts wing() (91 to about 125).
Fix: use kit/wood for the boards, give the bars rivets and a round brass gradient, and use the rendered land/shard as the crest, split over both wings.

8) SHOULD. Journey, Places, the sky.
Wrong: the far peaks are pale see-through polygons with hard corners; beside the rendered rocks they look like broken glass.
Proof: full save, left edge at Coral Lagoon, dpr 3.
Place: src/ui/map.css .jp-world (line 7, SVG path "p").
Fix: remove the two hard shapes. Put one blurred row of peaks from land/peak at 25 % there, or only the gradient and soft clouds.

9) SHOULD. Common find, the plate.
Wrong: the seal of the most frequent find is three plain grey circles, like a radio button. Rare, Epic and Mythic have a cut shape. It also shows on the gold Radiant plate when the crystal is Common.
Proof: forceRarity('COMMON'), 1.5 s after the strike, dpr 3; Radiant Lilac Cluster.
Place: src/render/rarity.ts drawRarityBadge (43) and rarityIcon (27): no outline for Common, so an arc is drawn.
Fix: give rarityOutline a rounded pebble of seven uneven points for Common, two stone tones and one glint upper left. On a Radiant plate draw a Radiant sign.

10) SHOULD. New hammer Prism Plasma, the wall.
Wrong: the workshop wall turns salmon pink behind a teal and gold hammer. Pink is in no palette and fights the hammer.
Proof: forceReveal('evolve'), 3.9 s.
Place: src/ui/celebrate.ts, case 'evolve', plasma: '#C86BFF' (319).
Fix: use teal #2CC4B0, the colour of its glass.

SMALLER, only if time is left:
- src/ui/scenes/moment.ts: "Trophy won" shows the island on a plain bar, no brass foot, so no trophy; "Mastered" shows five plain yellow dots. Stand the island on land/base_brass; use cstar or star pictures for the notches.
- Chest: the key on the prize card has a teal gem, the key in the pill above it a ruby. Same key, two designs. Render chest/prize_key from the icon's model.
- Vault hall: two cut-off lantern mirrors on the floor at both edges look like stray knobs. Darken them in vault/roll_hall.

4. NOT CHECKED
Sound, smoothness, reduced motion, landscape and desktop. Only the bench at 320x568 and 430x932. Not seen: Gold Fever, Mega and golden rocks, cart mole, Titan stages 2 and 3, Titan win and loss, dig bosses in play, Open 10, skin copies, daily gift opening, 13 of 17 hatchings, forge steps II and III, a worn skin on the bench. Celebrations were forced with the debug hook, not earned; the full save is hand-made. Picture sets were checked on contact sheets, not each at full size; 41 of the 68 skins were seen only as cards on My skins, some of them cut by the scroll edge. The version before the update was not built for comparison.

## Animation director

ROUND 3, ANIMATION DIRECTOR. Judged 01721f4, nothing changed or pushed. 390x745, film frame by frame on the test clock, traces at CPU x4 on a cloud machine without a GPU: script and layout times are usable, paint times are not. All ms below are at x4. round1.md and round2.md are not in this commit, so I could not mark repeats.

1. VERDICT
I would stop because the game hitches exactly where it should sing: when a rock gives way and the money comes in, the page is measured again and again, and on a slow phone the whole room is repainted in one frame. The Hammers page also assembles itself in front of me. I would come back for the openings, which clearly climb by rarity with Primordial far on top, for the Titan's end, the buddy arrivals and the chest.

2. SCORES
- Opening title, first strikes: 8. Clear wind-up, hit, settle.
- First break: 6. Good picture, hitches when the rock gives way.
- Common break: 7. Short and clean; the next-place strip tells the sum early.
- Epic break: 8. Own shape, room to rest.
- Mythic break: 6. Great burst, but the outline moment reads as a fault.
- Golden break: 7. The melting is lovely; sum told early.
- Openings: Common 7, Rare 7, Epic 8, Legendary 8, Celestial 9, Primordial 10. The code has six rarities, not seven.
- Buddy unlocks (Quill, Emberpup, Atlas): 8. Each has its own scene. Atlas leaves the lower third empty.
- New hammer look (evolve): 8. Weight, steam, rest.
- Forge step: 6. Hard-edged flash on the last blow.
- Normal upgrade: 7. Quick answer on the hammer; gems counted before they fly.
- Re-cut: 6. Only misses filmed ("Kept"); quiet, result told early.
- Flight to a new place: 7. Good flight, the name slams in cut off.
- Titan entrance 8, special attack 8, end 9.
- Menus: 5 for Hammers. Others 7 to open; closing is a plain fade.
- Level up: 7. Daily gift: 7. Chest: 9.

3. FINDINGS, worst first

1) MUST. Bench, every break and payout: layout forced inside the frame loop.
Proof: one minute of play on the early save (27 rocks) had 51 forced layouts/styles over 8 ms; inside frame callbacks 61, 642 ms in total, worst 23 ms. First break, new save: when the rock gives way (+481 ms) one 143 ms task, with two forced layouts of 19 and 14 ms from look > showClear > slotFor; at +2.5 s roll > fit, 11 and 11 ms. Mythic: flyHome > stageNow plus look > stageNow, 33 to 37 ms.
Place: src/tutorial/tutorial.ts stageNow (184), slotFor (222), protect (231), showClear (238), tipScene (about 560); src/ui/hud.ts second stageNow (263), roll/fit (570-600), flyHome (777); tellGoal > centreIn.
Fix: keep one stage measurement (width, height, topbar and dock heights) in hud measure(), renewed only on resize or dock change, and give it to the tutorial and flyHome. Work out slotFor/protect once per card, not per frame. In roll, fit once at the start for the longest number it will show.

2) MUST. Bench on slow phones: when the quality governor lowers sharpness, the whole room is rebuilt in one frame.
Proof: twice in one minute of play, tasks of 233 ms (Scene build 86) and 183 ms (63); in the mythic run 297 ms at +6.3 s (build 83 to 92, splitNear 56). The rescue for a slow phone is itself the biggest hitch.
Place: src/render/background.ts, geoKey (334) contains layout.dpr; the one-go build is at 415.
Fix: when only dpr changed, keep drawing the old scene scaled and build the new one through the staged path travel already uses (first/make(..., true), 380-386); swap when ready.

3) MUST. Hammers page: pictures arrive late, in four steps.
Proof: mid save, 6 s after load, tap Hammers, real time, CPU x1. Time from finger down: 200 ms empty stage and hammer shelves without wood; 233 ms hammer on a plain drawn stand; 267 ms the rendered stand replaces it; 300 ms the room pops in behind. I could not see the end of this at x4 (my film stopped before the page opened).
Place: src/ui/sheetShop.ts stageNode/wake (about 300-325): art.show runs only at the first canvas frame. src/ui/hammerStand.ts roomUp, allHere, standOnItsWay already exist.
Fix: call roomUp() and take the held hammer on pointerdown of the Hammers button. On the page draw nothing for the stand while standOnItsWay(), then fade room, stand and hammer in together over 160 ms once allHere settles.

4) SHOULD. Mythic break: the outline moment looks like a rendering fault.
Proof: late save, frames 102 to 153 ms: hard cut to a nearly black stage with two thin outlines, about 4 frames, then straight to a bright burst. Buddies and colours vanish and pop back. Two large brightness changes in under 0.1 s, against the rule of fades of 200 ms or more.
Place: src/render/fxRarity.ts OUTLINE_FOR (0.06), drawOutlines (0.94 black); called at renderer.ts:1003.
Fix: ease the dark in over the last 200 ms of the hold, to 0.6 at most so buddies and hammer stay as dim shapes; let the gold line grow with it and carry it into the burst.

5) SHOULD. Next-place strip tells the sum before the coins land.
Proof: golden: strip 9.4M > 9.76M at 180 ms, purse only about 1800 ms. Common: 38.4K > 38.6K at 180, purse at 1600. Re-cut: strip changes at 60 ms, before the "Kept 344K" words are up; purse at 1000 to 1100.
Place: src/ui/nextStrip.ts update (32-46) reads engine.state().coins and view.nextPlace.share; the purse in hud.ts:865 subtracts aloft and goalNews.
Fix: pass the purse's own shown value into update and use it for sum and share; keep the real state only for whether Travel is allowed.

6) SHOULD. Forge step: the flash of the last blow has a straight cut-off edge.
Proof: forge show, Guard hammer step, 1200 ms: a pale yellow block with a flat bottom and square corners lies across the shield; gone by 1600.
Place: src/ui/forge.ts, the stepped branch (about 405-411): ctx.rect + clip around white(o.visual, ...).
Fix: whiten only the new part (drawParts for has-1, tinted on a small prepared canvas), or fade the lower 25% of the band with a gradient mask.

7) SHOULD. Flight to a new place: the name comes in too big and is cut on both sides.
Proof: real time, 1046 ms: only "ndstone Can" can be read. It starts at 2.5; the design allows 1.6, or less if the room is less.
Place: src/ui/travel.css:84 tv-stamp.
Fix: start at scale(var(--from)), set in travel.ts to min(1.6, stage width / name width). Keep the 0.92 and 1.05 rebound.

8) SHOULD. Trait label: text runs out of its pill.
Proof: mid save, Frozen Cavern: "Strike when they meet: ×1.5" passes the right edge of the pill for about 0.9 s or more (film time 1700 to 2600 ms).
Place: src/tutorial/traitLabel.ts (width set to ribbon.w), src/tutorial/tutorial.css:445-466, text in src/game/placeRules.ts:30.
Fix: shorter text "Hit both: ×1.5", and width max(ribbon.w, content) limited to the stage less 24 px.

9) SHOULD. Upgrade that reaches a milestone: half the gems have no flight.
Proof: late save, Power upgrade: purse 1,900 > 1,905 at 120 ms with nothing in the air; gems leave the card from 240 ms and land at 1320 to 1440, counting to 1,910.
Place: src/game/engine.ts raise() adds MILESTONE_GEMS (5) at once; src/ui/hud.ts:928 case 'milestone' only calls dock.show.prize and holds nothing back.
Fix: hold the 5 back from the shown purse on 'milestone' as goalNews does for goals, and release them when the card's gems land.

10) SHOULD. A bench hint lies on top of a menu that is opening.
Proof: Hammers, real time x1, 200 to 233 ms: the "Chest ready!" card floats half faded over the page's stage. Goals, test clock, 0 ms: "The green moved! Hit it there for ×1.25 coins" over the empty page.
Place: tutorial layer z-index 40 (src/tutorial/tutorial.css:5), its fade-out runs on while the page is up.
Fix: when a page opens, put the hint layer below the page at once, so it fades underneath.

Order for builders: 1 and 5 both touch hud.ts, give them to one person together with 9. 2, 3, 4, 6, 7, 8, 10 are separate files (8 and 10 share tutorial.css).

4. NOT CHECKED
- No real phone and no GPU: whether paint keeps 60 fps is open. Paint of a strike left out, as asked. No picture decode over 8 ms was seen in the traces.
- A re-cut that hits the green: all my attempts missed, so its winning show is unjudged.
- Menus at CPU x4: filming ended before the page appeared, so I give no opening time there.
- Pip's unlock and the first half of the golden rock's arrival were filmed but not looked at. The gem hammer purchase show was not filmed.
- Only 390x745. Not checked: other sizes, landscape, reduced motion, sound, ten-key openings, other buddies, other Titans, a second visit to each show.
- Finding 6 was seen on one hammer and one step; 8 in one place; 9 on one upgrade.
- Causes come from reading the code and traces; none of the fixes was tried.

## The one who asked

Round 3 report: the person who asked for the update. Commit 01721f4 against dbc9040 (shared branch), both built and driven side by side, mostly at 390x745.

#### 1. Verdict
Most of the list is kept, and Titans, openings, buddies, hammer shop, Skills and intro show it at first glance. What would make me stop: hours 4 to 9. Each new place spends its Titan and nearly all its crystals within about 40 minutes, then the late places go on for 2 to 3.5 hours. What brings me back tomorrow: the next Titan, an egg in the nest, the Primordial shelf. The bench, which I look at most, is the least changed screen, and its five menu buttons became smaller and duller.

#### 2. Wishes, one by one
KEPT = I see it without an explanation. PART = see findings.
1 Titans: KEPT (jointed bodies, own arena, swipe / parry / tap instead of rings on a still picture)
2 Skills: KEPT
3 Breaking: KEPT (shell opens in layers, rock and find stay visible; the Mythic has its own blackout)
4 Overlap, cut-offs, scroll: nothing new found in my pictures; I did not run the layout specs
5 Coins: PART (F2, F3)
6 Skins: 28 to 68 KEPT; browsing them PART (F5)
7 Keys KEPT over ten hours, weaker in the first 20 minutes (F6); openings KEPT, all six differ, Primordial clearly on top
8 Natural progression: PART (F1)
9 Menus: KEPT
10 Level Road: KEPT
11 Hours without boredom: PART (F1)
12, 22 Hammers and shop: KEPT, the clearest before/after of the menus
13 Smoothness: KEPT for the intro. CPU slowed 4x, 9 s of intro: 113 frames before, 291 now; median frame 83 ms before, 33 now; frames over 50 ms 92 before, 13 now. Break, late save, one run each: median equal (33 ms), p95 equal (83), worst 233 before, 117 now. But the idle late bench has p95 67 ms against 33 before (one run each, so a hint, not a finding)
14 Buddies: KEPT (17; saw the Atlas scene, not all 17)
15 Re-cut and upgrades: KEPT. "Slightly improved" is what the re-cut is
16 Goals, chest, daily gift: KEPT
17 Icons: PART (F4)
18 One style: KEPT
19 Sound: not judged
20 Title and intro: KEPT
21 Workspace: KEPT (rock free of labels, helpers dimmed)
23 Hunt for low quality: this round

Scores: Titan fight 9, openings 9, hammer shop 9, intro and title 8, Skills 8, hatching 8, Journey 8, chest and daily gift 8, Goals 7, re-cut 7, My skins 7 (little room for the cards), bench 6 (nearest to the old one).

#### Numbers you asked for
**Keys** (pacing player, seeds 12345 / 777 / 4242; Titans counted as beaten when they wake. I added pass and Titan claims to the OLD simulator, which lacked them, so both count the same sources):
| | new, minutes | old, minutes |
|---|---|---|
| 1st | 0.0 | 0.0 |
| 5th | 4.4 / 3.9 / 3.3 | 0.4 / 0.3 / 0.8 |
| 10th | 11.0 / 10.1 / 10.4 | 4.4 / 3.9 / 3.3 |
| 20th | 19.3 / 19.5 / 21.9 | 9.2 / 9.6 / 10.1 |
| 50th | 78 / 58 / 66 | 22 / 24 / 25 |
| keys in hour 1 | 42 / 50 / 46 | 115 / 112 / 112 |
| ten hours | 292 / 294 / 309 | 914 / 903 / 878 |
So 3.0x rarer over ten hours, 2.2 to 2.7x in the first hour, about 2.1x up to the 20th key. The simulator skips the lesson, so a real first key comes later than 0.0.

**New in each hour** (tests/diary.ts, seed 12345; skins, crystals, stars and mastery left out):
- 1: Drill, Magnet and Guard hammers, benches 2 and 3, places 2 and 3, Titans 1 to 3 begin, first shelf, 2 buddies, first forge step
- 2: place 4, Titan 4, Fever hammer, bench 4, armoured rocks, 4 buddies
- 3: place 5, Titan 5, twin rocks, Prism, bench 5, 1 buddy
- 4: place 6, Titan 6 stages 1 and 2, 3 buddies, a forge step
- 5: Titan 6 stage 3, Lucky, 1 buddy, place 6 chapter
- 6: bench 6, place 7, Titan 7 stage 1
- 7: Titan 7 stages 2 and 3, shelf, 2 buddies, place 7 chapter
- 8: Cosmic hammer, a forge step, level 30 title
- 9: Ember hammer, dig floor 10, a forge step
- 10: place 8, all of Titan 8, shelf, three forge steps

**Longest stretch, seeds 12345 / 7 / 99, 12 hours:** nothing new of any kind 32 (5:09 to 5:41) / 33 (10:06 to 10:39) / 46 min (7:22 to 8:08). Nothing but skins and small steps 46 / 84 / 68. No aim reached 81 (4:28 to 5:49) / 84 (5:56 to 7:20) / 71 (6:10 to 7:21). The first three hours are not overwhelming on paper; I did not play them by hand.

#### 3. Findings, worst first
**F1 (must) Hours 4 to 9, wishes 8 and 11.** A late place gives everything at once, then nothing. Royal Vault lasts 203 / 220 / 228 min; its last crystal is found after 16 / 8 / 6 min and Titan stage 3 falls after 37 / 39 / 38. Magma Rift: 144 / 140 / 146 min, Titan done after 37 / 36 / 37.
- Cause: src/titan/data.ts:9, TITAN_WAKE = [25, 100, 300] is the same for every place, though later places take many times more rocks.
- Fix: a function wakeAt(tier) giving [25, 300, 900] from place 6 on. Use it in titan/model.ts:69 and :249, game/aims.ts:65, game/engine.ts:2247, titan/uiHall.ts:36 and tests/pacing.ts:168.
- Tried in a scratch copy (model, aims and pacing.ts changed; engine.ts:2247, a debug path, and uiHall not): pacing.test.ts 36 of 36. Longest stretch without an aim 79 to 55 min and 76 to 65 min (seeds 12345 and 7, with a player who also crafts skins). An improvement, not a cure.
- Watch: a Titan already awake but unbeaten in an old save would fall asleep again. Keep it awake. The comment in data.ts ties the wakes to stars 2 to 4; stars (MASTERY_THRESHOLDS, balance.ts:323) would no longer coincide. Other tests were not run.

**F2 (should) Bench, upgrade you cannot pay, wish 5.** With 100 coins, a tap on Power (1,600) shakes the card and flashes the coin pill red for a moment. No words: not how much is missing, not how to earn it. Same as the old version. The brief promises "what you lack says how to earn it", and the shop does it ("1,995 more gems", then "Gems come from Jackpots and goals", "Go to Goals").
- Cause: src/ui/dock.ts, deny().
- Fix: also show the existing toast, "1,500 short. Crack rocks to earn coins", once per few seconds.

**F3 (should) Top bar, gems, wish 5.** The gem pill has a green plus, which reads as "get more gems". It opens the Hammers page, where gems are spent.
- Cause: src/ui/chrome.css:171 (.gem-pill::after) and the click in src/ui/hud.ts, about line 132.
- Fix: remove the plus, or let it open the same "Gems come from Jackpots and goals" card with Go to Goals.

**F4 (should) Bench, the five dock buttons, wish 17.** Beside the old build these look like a step back. Pictures measured: 49 to 57 px before; 34 px now (Skills 40). All five keys are the same brown. This is a side effect of round 2 L1, whose order asked for a felt dish of about 44 px.
- Cause: src/ui/chrome.css:365, --nav-ico: 34px, and the #hud .nav-btn background from line 1024.
- Fix: keep the walnut, set --nav-ico to about 42 px at 390 wide and let the picture rise over the key's top edge as the old ones did. Check the badge, and 320x568.

**F5 (should) Vault, My skins, wish 6.** 68 skins are seen through a small window: the list is 315 px of 745 high for 5,028 px of cards, so 16 screens of scrolling with under two rows in view (320x568: 274 of 4,331). The preview above stays at full height.
- Cause: src/vault/vault.css:265 (.vk-stage, fixed height var(--stage)) and :319 (.vk-list).
- Fix that moves no layout while scrolling: lower --stage by about 60 px. Also add a row of rarity gems that jump to their heading, instead of a filter behind one button.

**F6 (should, small) Keys in the first 20 minutes, wish 7.** One key a minute, and 26 / 29 / 30 of 68 skins owned after hour 1 (seeds 12345 / 7 / 99). Then only 5 to 9 new skins from hour 5 to 10; that player does not craft, and one who does gets a Legendary about every two hours.
- Cause: several first-time prizes fall together (daily 1, wanted 2, level 2, shelf 2, dig boss, Titan 3).
- Fix: KEY_REWARD.wanted 2 to 1 (src/vault/types.ts:127) and the first place's shelf 2 to 1. Not tried; run the pacing tests. This one is your call: the total already keeps the promise.

#### 4. Not checked
Sound by ear. A real phone. The first hours by hand (the hour list is the simulator's). Whole Titan fights to the end and stages 2 and 3. 15 of 17 hatchings (saw Atlas's scene and Sprocket's repeat). Deep Dig. Crafting on screen. Landscape, 430 wide; 320x568 only for the skins list. The layout, overlap and scroll specs. The old version's hour-by-hour novelty, as it has no diary, so I cannot say whether the lull in F1 is better or worse than before.

Nothing in the repository was changed or pushed.

## Player near the end

ROUND 3, PLAYER NEAR THE END (commit 01721f4, nothing changed or pushed)

Main save: late, with level 60 + 40 stars (100), 66 of 68 skins, 17 buddies, all hammers at Forge III, 34T coins, Power 212, 67 shards after prestige. Variants: 68 of 68 skins, 999Qa coins, level 45, level 99, just after prestige.

1. VERDICT
Would stop: at the end gems and dust buy nothing, and Power shows "15.3B to 15.3B" for 4.7T. Growth looks finished although it is not. The better a skin is mastered, the less you see of your own hit. A flat coloured diamond flashes under the hammer after its idle twirl.
Would come back: the restless Titan, gold watches, the long-aim strip, deeper dig floors, the last skins. The Primordial opening is the best scene in the game.

2. SCORES
- Bench, waiting: 8. Rock is the clear centre at 320, 390 and 430; hammer and buddies stand beside it.
- Bench, strike with a mastered skin: 5. Rings and stars hide the break (F2).
- Gold Fever: 8. Gold rocks, sum and timer stay readable.
- Mega Geode: 8. Targets clear, also at 320.
- Mythic and Radiant finds: 8. The worn skin dims, the crystal leads.
- Titan 7, Titan 8, Hall, beaten-stage card: 9. Clear warnings, watches give a reason to return. There are eight Titans, none at Coral Lagoon.
- Prestige sheet and scene: 8. Says what stays and what it brings.
- First rocks after prestige: 7. Fast, then "New hammer" for an old one (F5).
- Deep Dig camp and first floor: 8. Cart stops 5, 10 and 15 are clear.
- Primordial 10, Celestial 8, Primordial copy 8.
- Menus with everything owned: 8. I saw no list scroll into empty space on the pages opened.
- Large numbers: 8. 999Qa, 123M gems, 915 keys and 99,999,999 dust fit at 320x568.

3. FINDINGS

F1 (must) Bench, end of the idle hammer twirl: a flat striped diamond flashes under the hammer.
Proof: 390x745, wait about 10 s without a tap. As the twirl ends, a hard-edged diamond about 150 px wide, in the skin's trail colours, lies round the handle for roughly 0.2 s, cut off by the meter. Seen again about 9 s later. Seen with starheart, phoenix, dawnbreaker, moonmoth. Not caught with compass (short sample, not cleared).
Cause (by reading): src/render/hammerSwing.ts twirl() ends at base.angle minus a full turn; the next frame in src/render/renderer.ts (about line 478) is back at base.angle. src/vault/skinFx.ts drawTrail() (line 381) takes that jump for a very fast turn and draws a full circle in 4 steps, hence the diamond.
Fix: in drawTrail, before h.push, bring the new angle within half a turn of the last one: angle -= TAU * Math.round((angle - last.angle) / TAU). Add a unit test with a jump of one full turn. About 15 min.

F2 (must) Bench, every Perfect or Jackpot with a mastered skin: the effect hides the rock breaking.
Proof: 390x745, film at 90 ms. Starheart with 9 copies: from contact for at least 0.35 s wide gold rings, a throw of stars and a pale glow cover much of the rock; cracks and the split can hardly be followed. Same save with 1 copy: clearly less gold, the rock is easier to read. The same gold rings lie over eclipse, timeglass, phoenix, dawnbreaker, firstgem and stormcrown, so rare skins look alike at the hit. Not the hammer: same with standard and starfall. Related to A2, V8 and V9 of round 1, but this is the strike.
Cause: src/vault/skinFx.ts starBurst() (line 215): from star 2 a ring to 300 u, 14 to 20 stars and a glow over 0.85 s. starReach() (line 212) enlarges the skin's own burst by 1.2, on top of BURST 1.3 in skinLadder.ts. Starheart's impact() adds three rings and 40 sparks. underBlast in skinArt.ts limits only the wide light.
Fix: in starBurst end the ring by 0.25 s and at about 140 u, use at most 8 stars, start them outside the rock, drop the glow for Legendary and up; starReach 1.0 for Celestial and Primordial. Film the seven skins again. About 35 min.

F3 (must) Power card and Power sheet: a purchase of 4.7T shows no gain.
Proof: Power 212, Coral Lagoon: "15.3B to 15.3B" on the card and on the sheet, at 390 and 320, above a green 4.7T button. One level there adds about 0.5%, less than the three digits shown. At Power 140 to 169 the numbers still differed at every step.
Cause: src/ui/text.ts upgradeText() (lines 87 to 99) formats now and next separately. "gain" in the same function already holds the true difference.
Fix: when both strings are equal, show the gain instead ("15.3B, +70M") on card and sheet, and preselect "to 220" on the sheet, because the +25% step is what the player buys. About 30 min.

F4 (should) End of the economy: gems and dust have no use left.
Proof: all hammers at Forge III, 130K gems. Goals still offer 5 gems, and the Pass says of gems "Buy hammers and forge them". With 68 of 68 skins, Open 10 gives "0 new, +6,330 dust" and dust can only craft missing skins.
Cause: gems are spent in three places only: engine.ts 2407 (buy), forging.ts 37 (forge), engine.ts 2719 (skill reset, 100). Dust in one: vault/model.ts 466 (craft).
Fix: on Hammers, once every hammer is Forge III, put one repeatable gem purchase in the foot, for example the existing "Double coins for 20 rocks", with a daily limit. It touches the economy: the lead should set the price and run tests/pacing.test.ts. For dust at 68 of 68, at least stop praising it on the ten-finds page. About 40 min for the gem part.

F5 (should) After prestige: "New hammer, Iron Pick" for a hammer the player had long ago.
Proof: Power back to 10 about nine rocks into the new run. A full-screen scene shows Iron Pick with "Take it", while Cosmic Breaker with the Starheart skin is in hand. "Take it" changes nothing visible. By reading, it comes again at 20, 30 and 40 after every prestige.
Cause: src/ui/hud.ts line 1067 sets seenLook = 1 on prestige; line 946 then shows the scene again.
Fix: with totalShards above 0, replace the scene by the short bench line "Power 10: +25% coins". About 20 min.

F6 (should) Top bar: level stands at 60 for ever.
Proof: levels 99 and 100: the badge says 60, the Journey says "Master level 99" and "Master level 100". The strip below calls the same thing "Mastery Stars to a chest: 39/40". Three ways to say one thing, and the one always on screen never moves.
Cause: src/ui/hud.ts lines 868 to 880 use artisanLevel only and do not watch masteryStars; the strip text comes from src/game/aims.ts.
Fix: show ARTISAN_MAX + masteryStars, add masteryStars to the cache check and the aria-label, and write "Master level 100: chest" on the strip. Check three digits on the badge at 320. About 20 min.

F7 (should, small) Vault, copy of a Primordial: "+6000 dust" stands directly above "94,000 dust saved".
Cause: src/vault/scenes/stage.ts line 529 prints find.dust without toLocaleString('en-US'); line 489 has it. Fix: the same call. 2 min.

4. NOT CHECKED
- Titan 7 and 8 to the end: opening part of each fight only, no win or loss scene.
- Deep Dig beyond the first floor: no bosses, relic choice, going deeper or result page.
- The first prestige hint on the goal bar; I opened prestige from the Journey.
- A whole hour of play. "Something new every few minutes" is judged from the aims on screen, about 60 rocks and docs/v8/notes/late.md, not from an hour's session.
- Places 7 and 8 as benches, sound, frame rate, reduced motion, landscape. 430x932 only for the waiting bench. No comparison with the old build.
- My save was edited by hand. Its "level 50 prize" and "+15 keys from a Radiant row" notices come from that and are not findings.

## Newcomer

ROUND 3, NEWCOMER, commit 01721f4. Nothing changed, nothing pushed.

HOW I PLAYED: title and film in real time. Then a scripted player from an empty save, without the film (`__SKIP_INTRO__`): mostly real mouse clicks, 60% aimed at Perfect, buys what it can pay, opens each new button. Clock at 2x and 3x. 390x745 to about minute 27.6 (one reload from its own save at minute 9), 320x568 to minute 9. My script is slower than a hand (about 215 rocks in 27 min), so I also count in rocks and used your pacing model for time. That run never reached place 2; place 2, first Titan and the trip home were judged from a made-up save or from the real minute-9 save given 61K coins.

1. VERDICT
The first five minutes win me: title, film, first break, Pip, Iron Pick. What would make me stop: the road to the second place. After about rock 80 I repeat "Crack 75 geodes" while the strip reads 2K, 9K, 1K of 60K, and every green card I am told to buy pushes it back. Then the game contradicts itself: it gives me Pip's egg after Pip has hatched, and it never really tells me my first Titan is awake. What would bring me back: Pip, the Vault, the River Warden.

2. SCORES
- Title and film 9: colourful, clear, one tap at a time.
- First strike and lesson 8: one thing at a time; the flame 0/20 is unexplained.
- Bench, minutes 1 to 8: 8, something new nearly every minute.
- Bench, minutes 9 to 27: 5, long same goals, far aim.
- Goals page 6: wrong prize picture.
- Pip hatching 8: a lovely scene, but his perk sleeps for 100 rocks.
- Level Road and level rewards 5: the egg comes twice, a bench is shown as a house.
- Chest 8: clear, rich.
- Skills 8: good first pick, one button.
- Vault and first skin 8: clear, "Use it" is right there.
- Arrival at place 2: 8. Return to Riverbank: 3, false facts.
- First Titan: fight opening 9, being told about it 2.

3. FINDINGS

1) MUST. Level Road, level 3: Pip's egg is given after Pip has hatched.
Proof: 3 of 3 new games. At 390 Pip hatched at 4:47 and 6:12; at 7:15 and 8:56 the road offered "Pip's egg, Collect", then a full card: "Crack rocks to warm it. Your first buddy hatches from it. To the egg". Pip already stood on the bench. At 320 the first egg was still warming, and the same card paid 5 gems.
Cause: src/game/engine.ts:1636 lays the egg by itself at rock 40 and level 3, but the badge that leads to the road arrives later (rocks 55 to 80 in my runs). The prize then becomes a Buddy level or gems (engine.ts:659), while src/data/rewards.ts:288 and src/ui/sheetRoad.ts:135, 181 and 836 still call it Pip's egg.
Fix: in engine.ts:1636 do not lay the egg while level 3 is unclaimed on the road; the goal "Claim Pip's egg" (goalNow.ts claimPip) already takes it in one tap. For saves already past it, show "+1 Buddy level" when buddies.firstDone is set. Test: a new game sees one egg.

2) MUST. First Titan: his news runs out behind the travel scene.
Proof: real-time run, place 2 bought: "The River Warden is awake, Fight" is on the bar from 3.1 s to 9.1 s, under the arrival scene. When the bench is back the bar says "Crack 5 geodes". It did not return in the next 10 minutes of another run. The arrival tile only says "A Titan sleeps here", about the other Titan.
Cause: src/ui/hud.ts:697 keeps calling objective.update() during travel, and src/ui/ask.ts (createBarPicker, BORROW = 6) counts those seconds as told, for the whole visit.
Fix: do not count seconds while travel.active or any page covers the bench (pass 0). Let the very first Titan stay on the bar until his card has been opened once.

3) MUST. The way to place 2 is far too long for somebody who buys what glows.
Proof: my player had 12.4K of 60K at rock 200 and about 11K at rock 220. The strip fell from 10.8K to 1.2K after one Buddy upgrade. Your own model (tests/pacing.ts simulate, digs off, 3 seeds): the tested player opens place 2 at 10 to 12 min, but only because `thrift: 0.08` refuses any upgrade above 4.8K. With thrift 2 (buys all it can pay): 18 to 21 min. With aim 0.18 as well: 31 min. With aim 0.25: 18 to 35 min. The design says 8 to 12.
Files: src/data/catalog.ts:26 (unlockCost 60_000), tests/pacing.ts:105 and 325, src/ui/goalNow.ts.
Fix: add this buyer (aim 0.18, thrift 2) to the pacing test with a limit of about 20 min and lower the price of place 2 until it passes; check that place 3 stays in its window. Also, once Power waits at 15, let the bar say "Save for Basalt Cliffs" with purse and price.

4) MUST. Going back to Riverbank plays a first arrival with false facts.
Proof: real new-game save, place 2 bought, Journey, Riverbank, Travel: "Stop 1 of 9, Riverbank", with "Richer rocks", "Six new crystals", "A Titan sleeps here". In my place 2 run its rocks paid 158 against 225, some of its crystals were already found, and one tap earlier the Journey said "Its Titan is awake".
Cause: src/ui/travel.ts:263 calls a place new when the tip `arrive-<tier>` is missing, and nobody marks `arrive-1`. The words come from src/ui/scenes/place.ts:37, 182 and 184.
Fix: first = tier > 1 and the tip is missing. Riverbank then always gets the short swoosh.

5) MUST. Goals page: a coin goal shows a gem.
Proof: 390x745, first visit, tap "Collect 10": the third card turns into "Crack 40 geodes" with a gem over 700. It pays coins; the bar shows a coin for the same goal. A newcomer reads 700 gems.
Cause: src/ui/sheetGoals.ts:178 sets `was = d` before the flip, so write() at line 154 finds nothing changed and keeps the old picture.
Fix: remember the drawn prize in its own variable (as picHtml does for the medal) and compare with that.

6) SHOULD. Gems have no use in all this time (N11, still there).
Proof: lesson step 5 says "Gems buy new hammers later". I had 139 gems at 6:42 and 411 at 27:55, the first hammer costs 250, and Hammers is still boarded up.
Cause: src/tutorial/staging.ts, piece `hammers`: due only from place 3.
Fix: also due at place 2, or as soon as the gems pay for the first hammer (not in the same minute as another piece).

7) SHOULD. Two flames with two numbers, one never explained.
Proof: from the first second CRACK carries a flame and "0/20", over the first lesson too. After the first hit a second flame with another number stands at the top right (15/20 below, 1 above). One is Gold Fever, the other the streak. I found no text that explains 0/20; the first Gold Fever at rock 20 comes unannounced, and its tip came only at the second one in one run.
Files: the fever strip on the CRACK button, src/tutorial/staging.ts, src/tutorial/tutorial.ts (tip `fever`).
Fix: hide the counter until the lesson is over, use a gold-rock picture for Fever, and say once at about 15/20: "Gold Fever at 20".

8) SHOULD. One thing, two names, in the first ten minutes.
Proof: banner "SILVER STAR, Pebble Agate" at 1:47, then the tip "Crystal frames" at 2:19, then a scene "Gold frame" at 5:55, while Riverbank also shows stars. The banner "HAMMER MASTERY 1" is called "notches" in the tip and the design.
File: src/render/fxCelebrations.ts:675 and 705.
Fix: "SILVER FRAME" and "HAMMER NOTCH 1".

9) SHOULD. Level 4 reward: "New bench" is a picture of a little house.
Proof: the road one tap earlier shows a workbench called "Oak Workbench"; the reward scene shows a red-doored house.
File: src/ui/rewardScene.ts:450 (workshopIcon) and :514.
Fix: use land/road_bench<era>, as sheetRoad.ts:181 does, and print the bench's name.

10) SHOULD. A tip can point at a button that does not exist.
Proof: seen once, in the made-up place 2 save: "Goal complete! Tap the gold button for your prize" while the bar showed "Goal done!" with no button and paid by itself. I could not repeat it from the real save in two short tries. The code allows it: src/tutorial/tutorial.ts:536 and 599 have no check for the end of the lesson.
Fix: ask for tutorial < TUTORIAL_DONE there, or delete the tip.

4. NOT CHECKED
Sound; frame rate on a phone; 430x932 and landscape; a Titan fight to its end and its prizes; opening the daily gift (I only saw the closed gift page and closed it); place 2 reached without help; the Deep Dig and the hammer shop (neither had arrived); the pass; the film at 320x568. The pacing test file itself did not finish in my 100 s limit, so I have no result for it.

## Returning player

Round 3 report, returning player at places 3 to 6: 3 must, 4 should (commit 01721f4). Nothing changed or pushed.

#### 1. Verdict
Stops me: the Sphinx shows one colour and asks for another, and one early tap halves my re-cut without a word. Once the next place is affordable, the goal bar repeats itself and hides goals and the waiting Titan.
Brings me back: the Titans. Each of the four has its own trick, a clear picture and a real prize scene, and a loss is back in play in one second. The new hammer scene, ten finds at once and the skins page are strong too.

#### 2. Scores
- Titan, place 3 (Sphinx): 6. Best idea, but the colours contradict (R1).
- Titan, place 4 (Grotto Heart): 9. Song, dark part and beam all read at once.
- Titan, place 5 (Glacier King): 8. Clear; mostly the same hold.
- Titan, place 6 (Furnace), stages 1 and 3: 9. The delayed fist is fair, and stage 3 is truly different.
- Loss and retry: 9. Useful tip, first blow about 1 s after the tap.
- Normal upgrade: 8. Hammer, card and number answer, and the goal waits its turn.
- New hammer: 8. Great show, late start (R5).
- Re-cut: 6. Handsome; the early tap spoils it (R2).
- Hammer Shop: 9. Big hammers, names, "Free at level 30".
- Vault, 23 keys: 9. Open 10 to the summary took 4 taps in 4 s when skipping.
- My skins with 5, 20, 50: 9. Owned opens first, hearts help. A change is 4 taps with keys in hand, 3 without.
- Buddies: 8. One tap on the buddy opens the page.
- Journey and Level Road: 8. Collect 5 shows the bench first, then the rest.
- Goals and daily gift: 8. Pass: 7, clear but quiet.
- Coins, gems, keys: 7. Told apart well; the gem "+" misleads (R6).

#### 3. Findings

**R1 (must) Sphinx fight, place 3, every stage: eyes and gems to tap have different colours**
- Wrong: the eyes and wrist seals light green (left), blue (middle), pink (right). The gems to tap are orange (left), blue (middle), GREEN (right). Green means left on her body and right under the thumb. Who remembers colours taps wrong and loses a flame. The orange gem matches nothing.
- Proof: 390x745, place 3 save, openTitan(3,1), order [0,2]. One picture shows the right eye pink while the right gem lights green, then the left wrist green above an orange gem. Also at 320x568. In addition the card says "Tap the seals", but a tap on the glowing left wrist seal did nothing (tapped stayed 0, flames 5).
- Place: src/titan/uiSigns.ts:205 (`seal` = #FF7A4A, #3FC7FF, #7BE08A) against art/titan_sandstone.py:33 (LIT = #3CF25E, #38AEFF, #FF74D2). Tap area: src/titan/uiFight.ts, sealAt().
- Fix: use the three LIT colours in uiSigns.ts, no render needed. Let sealAt() also accept a tap within about 40 px of the matching body seal.

**R2 (must) Re-cut: a tap in the first 0.6 s can only lose, and it halves the find**
- Wrong: the green always starts at least 1.8 rad ahead and the needle turns 3 rad/s, so nothing can be hit before 0.6 s. Taps count from 0.18 s. A quick second tap ends the cut and shows "Kept 66.5K" for a find worth about 133K.
- Proof: save mid with freeCut false. Tap Cut, then one tap: on the stage after 250 ms +62,500; on CRACK's place after 300 ms +66,500; after 500 ms +69,500. All three were misses. A second tap on the Cut button itself (180 and 350 ms) is safe.
- Place: src/game/engine.ts:86 (DIAL_ARM = 0.18), used at :2031; the 1.8 rad lead is in startRecut.
- Fix: ignore taps until the needle is about 0.35 rad before the green for the first time (at least 0.18 s). Keep Cut! dim until then. Test: a tap at 0.3 s changes nothing.

**R3 (must) Goal bar once the next place is affordable: it hides goals and the Titan for good**
- Wrong: "NEW PLACE! Travel to Royal Vault" stays until I travel. Staying for stars, I never see my goal's progress nor that this place's Titan is awake.
- Proof: my place 6 save (40B coins, 1,100 rocks there, Titan not beaten). 45 s of cracking, bar read 85 times: 76 times "Travel to Royal Vault", 9 times "Goal done", never the running goal, never the Titan. ask() gives only the place. The strip right below says "Travel to Royal Vault" as well, and Journey carries a "!": one message three times.
- Place: src/ui/objective.ts, waiting(): `place-N` has no end; src/ui/nextStrip.ts, setText(place, ...).
- Fix: show the place as news for 6 s, as the Titan does, then let Titan and goal take turns. The gold strip and the Journey badge keep the reminder. Make sure the strip has its own tap to the Journey (it has).

**R4 (should) Re-cut: the top bar is still live while the blade runs**
- W1 of round 2 is fixed for cards and menu buttons (they are inert now), but not for the top. One tap on goal bar, next-place strip, gems, level badge or settings opens a full page over the wheel.
- Proof: each tapped 0.7 s into the cut: Goals, Journey, Hammers, Journey (Levels), Settings opened. The cut waits behind (still RECUT, same coins 6 s later), so nothing is lost, but the eye loses the needle.
- Place: src/ui/recutPanel.ts, update(): only .cards and .navbar get `inert`.
- Fix: set `inert` on .topbar in the same line and clear it with the others. Keep Settings live if you want a way out.

**R5 (should) New hammer bought on the bench: the show comes 2 to 5 s late**
- Wrong: at Power 40 the bench plays a small upgrade, then nothing. The big scene cuts in later, in the middle of the next swings.
- Proof: mid save, Power 39: scene 2.0 s after the tap on a quiet bench, 2.6 s on film, 5.0 s when I kept cracking. From the Power sheet: 0.12 s.
- Place: src/ui/hud.ts:948, `push({kind:'evolve'...}, inMenu && !fromReward)`: on the bench it is not urgent, so it waits for calm.
- Fix: make it urgent whenever it comes from a purchase, about 400 ms after the tap, and skip the small answer on the hammer.

**R6 (should) Gem pill: the green "+" leads to spending, not to earning**
- Wrong: with too few gems I tap "+" to get more and land in the Hammer Shop on "In your hand". The way to earn them is two taps further (pick a hammer, tap "1,880 more gems": "Gems come from Jackpots and goals"). The coin pill explains itself in one line, keys have a full list.
- Proof: place 3 save, 120 gems.
- Place: src/ui/hud.ts:129 to 140, gemPill.
- Fix: drop the "+", or let the tap say "Gems buy hammers. Jackpots and goals bring them" with the button Hammers.

**R7 (should) Double coins has two different pictures**
- Wrong: daily gift and prize tray show a brass lantern, although lanterns are the entry to the Deep Dig. The Level Road and the Pass show gold coins on a spring. I read the daily gift as a Deep Dig lantern.
- Proof: Daily gift day 3, Pass prize 2 and Level Road stop 27, side by side.
- Place: src/ui/rewardScene.ts:442 (`boost: { art: 'lamp' }`) against the 'double' object used by src/pass/ui.ts:73 and the road.
- Fix: use the coin spring everywhere, lamp only for lanterns.

#### 4. Not checked
- Sound, real iPhone, frame rate, landscape, 430x932. 320x568 only for the Sphinx.
- Titan stage 2 at all, stage 3 only at place 6. Fights were won by a script with near perfect timing, so I cannot say how hard they are for a thumb. One loss, at place 4, without any taps.
- The old build was not compared. Travel to a new place, hatching, Deep Dig, prestige, Legendary and rarer openings were not played.
- Changing a buddy was followed only to its page, not to the end.
- Most saves were built by hand, so odd mixes (for example no crystals found) are mine and not reported.

## Second look, 09:20 to 09:35 UTC, commit `2ee481d`
Five of the six went through their own findings again; the sixth, who had held the game against the person's list, was not asked a second time. "Gone" means they
looked for it and it was not there any more.

| Critic | Gone | Better | Still as it was | New, and what became of it |
|---|---|---|---|---|
| Newcomer | 8 of 10 | 2 | 0 | the saving goal vanished at level 5; no upgrade for ten minutes while saving; a level prize told only during Gold Fever: ordered at once |
| Returning player | 7 of 7 | 0 | 0 | a rarity's gem said "no Legendary yet" while one was worn; its note stayed too long; the second icicle hid before the crown: all three mended |
| Near the end | 5 of 7 | 2 | 0 | the gem purchase broke into three lines at 320; the Power card promised a gain two levels away: both mended |
| Animation director | 6 of 8 | 2 | 0 | the hammer shelf stood empty while the big hammer loaded (mended); the goal bar changed in the middle of a break (ordered) |
| Art director | 7 of 10 | 3 | 0 | five weakest pictures left: Mega straps, Gold Fever, the passing Titan, the shards of the Rare, the first visit of the Deep Dig: all five redrawn |

Scores that moved most (first look, second look): the news of a Titan 2 to 9, the way back to Riverbank 3 to 8, New bench 4 to 9, Hall of Titans 6 to 9,
re-cut 6 to 9, Sphinx 6 to 9, a strike with a mastered skin 5 to 8, minutes 9 to 27 of a new game 5 to 7.
