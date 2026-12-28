# Round 2: what fresh critics found

Eight critics who built nothing judged the joined game (commit 3ebe4f4). Reports name a finding by its number.

| Branch | Findings |
|---|---|
| `claude/v8-break` | N15 |
| `claude/v8-buddy-home` | F10, F11, L6 |
| `claude/v8-dig` | L5 |
| `claude/v8-duel` | F8, F9, C1, C2 |
| `claude/v8-icons-lands` | L1, L2, L3, L10 |
| `claude/v8-journey` | F6, F12, N9, L11 |
| `claude/v8-late` | C3, C4 |
| `claude/v8-menus` | B2, B8, N12, L4, L7 |
| `claude/v8-moments` | B5, F3, F4, N4, N7, N8, N13, L13 |
| `claude/v8-play` | B1, B4, B9, N1, N2, N3, N5, N6, N10, N11, N16 |
| `claude/v8-skins-a` | F2 |
| `claude/v8-sound` | K1, K2, K4, K5, K7, K8, K9 |
| `claude/v8-titans-b` | L14 |
| `claude/v8-upgrades` | B3, B6, F5, N14, L9, K3, K6 |
| `claude/v8-vault` | B7, F1, F7, L8 |
| `claude/v8-world` | L12 |

## A player who comes back

### B1 (must) Bench, next-place bar against the Journey card
The bar says 'Royal Vault 88%'. One tap later the Journey card says '2.03B of 20B coins', a bar at 10% and '17.9B short'. The two screens contradict each other. A returning player believes one more session will do and is let down. After spending 400M the bar still says 89%. The mid save shows 'Frozen Cavern 57%' with 9M of 160M, which is 6%.
- Fix: Keep the growing fill, but never print its percent. In nextStrip.ts always write what the purse is short, '17.9B to go', as the last stretch already does. Take the percent out of the aria-label too. On the Journey card drop the second, different bar and keep '2.03B of 20B', so only one bar tells the way.
- Files: src/game/balance.ts (placeWay, line 510: logarithm of lifetime coins), src/ui/nextStrip.ts (words, about line 52: the percent is printed until 95%), src/ui/sheetMap.ts (place card: coins divided by cost)

### B2 (must) Hammers, Prism Cutter, Lucky and Cosmic
At level 29 the shop offers Prism Cutter for 2,000 gems with a green Buy button and says nothing more. Level 30 on the road gives the same hammer free. I bought it and one level later read 'You had it already, so it is forged to step I'. That step costs 1,000 gems and does +1% coins. Most of an hour-5 purse of 2,600 gems is gone for a hammer that was one level away. The same trap waits before level 35 (Lucky) and level 40 (Cosmic).
- Fix: Look the hammer up in the level rewards. While its level is not reached, show under the name 'Free at level 30, 1 level to go', with a tap that opens the road there. When it is five levels away or less, make that the main button and turn 'Buy 2,000' into the plain second button.
- Files: src/ui/sheetShop.ts (about line 460: the Buy button knows only gemCost), src/data/rewards.ts (lines 37 to 67: levels 10, 20, 30, 35 and 40 give hammers)

### B3 (must) Power card, Power sheet, hammer card in every place but the newest
The game shows a wrong number for what a rock pays. In Frozen Cavern the Power card says '43.8K Coins per crack', while the Journey says 'A rock here pays 112K' for the same place at the same moment. The engine pays by the higher one. Good, Perfect and Jackpot in the Power details are too low by the same factor. Whoever goes back to finish stars is told that income fell to a third.
- Fix: Let coinsPerCrack call crackWorth() from balance.ts with best = { tier: unlockedTier, stars of that place }, exactly as sheetMap.ts line 399 and engine.worthAt do. Add a test that both agree in every open place.
- Files: src/ui/text.ts (coinsPerCrack, line 41: its own formula, without the share an older place takes from the best one), src/ui/sheetUpgrade.ts (line 378), src/ui/sheetShop.ts (line 363), src/ui/upgradeShow.ts (line 22)

### B4 (must) Bench, reminder bubble after a pause
The yellow reminders cover what they stand beside. 'Skill point!' lies across the lower half of the letters of CRACK! and hides its own number badge. 'Open your chest!' lies over the top of the chest it points at and over the left end of the place sign. They come up after a few seconds without a tap, so a returning player who is looking around sees them at once, and they stay.
- Fix: For dock targets hide the word when both spots touch the Crack button: the ring and the badge already say it. For chest-btn place the word to the right of the dish at its middle height, or below its foot, and keep it off the place sign. Add the pairs bubble and Crack, bubble and badge, bubble and sign to the overlap test at all sizes.
- Files: src/tutorial/nudge.ts (show(): when the word would cover the Crack button, `covers` lifts it to target.y - height - 6, which is right on that button), src/tutorial/tutorial.ts (line 662: only the goal bar uses `under`)

### B5 (must) Level road, Collect 3
The road gives a named skin at level 44 (Pocket Jungle). A player who comes back to several prizes takes the big Collect button and gets a small pair of crossed hammers with 'New skin' among coins and gems. The skin is never named or shown, nothing on the bench mentions it, and My skins opens on the worn one. Collected alone, a road prize gets a full page with its picture.
- Fix: When the prizes hold a skin, hammer, bench or egg, show each big one first on its own page (the single prize page already exists, with 'Use it'), then the tray with the rest. At the least use the skin's own picture and name on the tile.
- Files: src/ui/rewardScene.ts (line 438: 'skin' returns ['New', 'skin'], with a general picture), src/ui/sheetRoad.ts (Collect all; the single prize page about line 780)

### B6 (should) Bench, Fortune card once Fortune is at its highest level
Fortune stars cost coins and I can pay for one (9T in hand, 80B asked), yet the card shows only '0 of 10' on a dark plate. There is no price, no green and no arrow. It looks finished, so the one new use for late coins stays unseen unless I tap a dead-looking card.
- Fix: While stars are left, draw the normal price button with a small star and '80B', green when affordable and slate with 'short' when not, with the round arrow. Keep the plate '10 of 10' for the end. A tap may still open the sheet.
- Files: src/ui/dock.ts (after(), line 178: stars and bar only; purchase(), line 108: treats it as finished)

### B7 (should) Vault, Open 10
With 11 or 12 keys 'Open 10' is slate wood, the colour the whole game uses for 'you cannot yet'. I took it as locked and opened one at a time.
- Fix: With 10 keys or more make 'Open 10' the green button and 'Open 1' the plain wooden one beside it. That keeps one green button per screen and slate only for what is out of reach.
- Files: src/vault/openPage.ts (line 77: kind 'later' whatever the number of keys)

### B8 (should) Skills with many points
Coming back with 28 points means about 33 taps, with a pause after every learn. Holding the button fills a whole stone in about two seconds and does it all in a few holds, but no word or sign on the page or in the tips says so. After a stone is mastered the card stays on 'Mastered' with no button, though 23 points are left, so I have to look for the next stone myself.
- Fix: With three points or more write 'Hold to learn more' in small type under the button. When a stone is mastered and points are left, choose recommend() once the show has closed, so the green button is there again. The comment at the top of the file already promises this.
- Files: src/ui/sheetSkills.ts (HOLD_MS and keepOn(); showCard() for a full stone)

### B9 (should) Bench, straight after closing Skills
News I have already seen plays again. Learning is celebrated on the Skills page, and when I go back a blue banner 'Steady Hand, Skill rank 2' with a column of light covers the rock and the place sign. After several learns it can follow me later still: it came up only after I had left Hammers. The banner is the old ribbon style, and 'rank' is a word the style guide replaced with points.
- Fix: Drop the banner and the light for 'skill-learned': the page has its own show. If the bench should answer at all, let the hammer glow once for 300 ms without words.
- Files: src/render/fxCelebrations.ts (case 'skill-learned', line 705)


## Motion on film

### F1 (must) New hammer at a Power milestone (also forge and level up)
The great show opens before its pictures are decoded. At Power 40 a flat yellow block on a stick over a toy anvil stands on a dark ground for about 1.1 s, then the real 3D scene cuts in. The same happens for a moment when forging (flat green hammer) and on level 10, 20 and so on (a pale box on a brown box under the badge). On a slower phone it would probably last longer.
- Fix: evolve.ts (lines 230 and 269) and forge.ts (378) fall back to drawHammerPreview, drawStand and anvil() fall back to drawn slabs and boxes, and celebrate.ts line 539 only starts preloadSprites without waiting. hammerStand.ts already has roomReady() (line 115). Do not start the show's clock or fade the page in until roomReady() and the sheets of both hammers are decoded, with a limit of about 1.2 s; keep the bench on screen meanwhile. Also fetch and decode room, stand, lamp and the next hammer's sheet once Power is one level below a new hammer (39 of 40) or the XP bar is over 80 percent before a level with a show. Leave out the fallback boxes in anvil(); draw nothing instead.
- Files: src/ui/celebrate.ts, src/ui/evolve.ts, src/ui/forge.ts, src/ui/hammerStand.ts, src/ui/scenes/hall.ts

### F2 (must) Bench: hammer twirl (idle, and other spins)
When the player waits, the hammer twirls once at nearly double size, and at the end it snaps in one picture to its small resting size and a lower place. A new player sees it about 3 s after pressing Play, while the coach explains the hammer.
- Fix: twirl() (hammerSwing.ts line 299) returns no length, and its angle ends a full turn away from rest. poseLength() (line 184) then reads that turn as far from rest and gives full size up to the last frame. In twirl() work with L = lerp(keys.restLength, keys.length, lift), where lift is sin(p*PI), use it for mid and the offsets, and return length: L. Then it starts and ends exactly at rest.
- Files: src/render/hammerSwing.ts, src/render/renderer.ts

### F3 (should) Title after the intro film
The great crystal flies to its cup on the shelf and disappears the moment it lands. The cup stays empty for about 1.8 s, then the crystal pops back when the title begins. The first prize of the game seems to be lost.
- Fix: drawHeart() in film.ts returns when home >= 1 (age 1.95), while intro.ts goes on drawing the film with filmShelf, whose HEART_CUP is null (lines 105 to 107), until the title takes over. Set filmShelf[HEART_CUP] = shelf[HEART_CUP] once f.open >= 1.95, or keep drawing the heart at its cup with home held at 1 until drawTitle runs.
- Files: src/intro/film.ts, src/intro/intro.ts

### F4 (should) Play: from the title to the first bench
Behind the opening tear stands an upgrade card, "Power 10 to 12, 60 coins". About 0.4 s later it is gone, and bare wood remains until the coach speaks. The first thing a new player sees on the bench is taken away again.
- Fix: The class tut-bare is only set by setBoard() in look() (tutorial.ts lines 698 to 724), after the game has begun to run, and .cards then still fades for 0.2 s. When the tutorial is created and on 'reset', call it at once: if engine.state().tutorial < TUTORIAL_DONE, set tut-on, and tut-bare for a step before UPGRADE, without a transition.
- Files: src/tutorial/tutorial.ts, src/tutorial/tutorial.css

### F5 (should) Daily gift
The prizes are paid twice to the eye. On the gift page the gems fly to the purse, which counts to 1,940, and the key to 2. When the page closes, gems and confetti burst out of the rock and fly to the purse again, which does not change, together with a "+1 key" line. The chest does the same. Also, a violet burst appears at the bare left edge of the page as the parcel is tapped: it belongs to the chest button hidden below.
- Fix: The payout event is put off while a page is open and played afterwards (renderer.ts lines 1114 and 1281), and onPayout() (fxCelebrations.ts line 395) knows no exception for these sources. Return early in onPayout for e.source 'daily' and 'chest', since rewardModals.ts has already flown them home, and keep the key line quiet for keys the page has shown. In hud.ts, case 'chest-ready' (line 957), skip burstAt while rewards.holding is true; the known fix there covers only the Titans page.
- Files: src/render/renderer.ts, src/render/fxCelebrations.ts, src/ui/hud.ts

### F6 (should) Unlocking a new place
The same news comes twice in a row. The flight ends with the big name "Frozen Cavern" and the bench. After about 0.4 s of bench a full page covers it again: "New place, Frozen Cavern" with the same island, confetti and a Continue button. The player has just arrived and is taken out again.
- Fix: hud.ts, case 'unlock-tier', queues the 'tier' card and 'select-tier' starts the flight at once. Show one of them. Best: keep the flight and add the three facts (pay, new rock, Titan) as tiles under the name for about 1.5 s, with a tap to go on. If the card must stay, let it open straight out of the clouds, before travel.ts takes its sky away, so that the bench is not shown between.
- Files: src/ui/hud.ts, src/ui/travel.ts, src/ui/scenes/place.ts

### F7 (should) Vault: Open again
After "Open again" the result cuts hard to the whole Vault menu with tabs and buttons for 0.1 to 0.25 s, then the next opening fades in over it. It flashes every time, on the button that is tapped most.
- Fix: stageShow() takes 'is-opening' off the host and calls own.close() before run() starts the next show (vault/ui.ts about lines 248 to 275). When after.kind is 'again', keep 'is-opening' on and leave the old show in place. Start the new one above it, and close the old one when the new one has faded in (220 ms).
- Files: src/vault/ui.ts

### F8 (should) Titan card
The first time a Titan's card opens, the round picture shows another creature: a grey boulder with cartoon eyes and a green bib. Between 0.4 and 0.6 s after the tap it is swapped for the real Titan. It spoils the first look at the best art in the game. A bench tip also lies across the picture for the first moments.
- Fix: titanPortrait() calls draw() at once, and the rig then uses the stand-in from boulder.ts until loadPack is done (uiArena.ts lines 463 to 471). Call draw() at once only if sprite(body.sheet) is there. Otherwise leave the disc dark with two glowing eyes, as titanFace does, and fade the canvas in over 200 ms when it is ready. Load the pack of the Titan named on the goal bar in idle time.
- Files: src/titan/uiArena.ts, src/titan/boulder.ts

### F9 (should) Bench: "Stage 1 is awake" banner
At its end the banner flies up and shrinks over the next-place strip and the goal bar while it is see-through. For about 0.35 s "The Basalt Colossus" is written over "Sandstone Canyon 20%" and neither can be read. Before that the 74 px banner covers the top of the rock for over 2 s while the needle runs.
- Fix: announce() (uiEntry.ts about lines 132 to 152) lifts the whole banner to the bar from 86 to 100 percent of its run while opacity falls to 0. Fade the words out in place in 120 ms first, then send only .tt-wake-face to the bar's icon. Put .tt-wake (titan.css line 313, top 20%, height 74 px) in the news band at y 126 to 172 with a height of 46 px, so it leaves the rock free.
- Files: src/titan/uiEntry.ts, src/titan/titan.css

### F10 (should) Hatching: Delver
The egg dissolves into light, and then an empty plank with a little dust is shown for about 1.2 s before the bench breaks up. Nothing says the egg went into the bench. For a Legendary it looks as if the prize was lost.
- Fix: The hatch starts with a tremble that peaks at 1.1 but stays tiny; the boards fly from 1.15, and the lamp only peeks out at 2.45. Let the egg stand on the plank at the start and drop through it at 0.25 to 0.45, leaving a hole with light, and move the shoves, boards and peek about 0.7 s earlier.
- Files: src/buddy/cast/delver.ts

### F11 (should) Hatching: skipping
A tap in the first part of a hatching does nothing. The Skip button appears only about 1.3 to 2.2 s after the start, and a tap on the picture before that is dropped. In my test a tap at 1.1 s was ignored and the show ran on. Forging takes a tap at the same moment.
- Fix: hatch.ts line 390 shows the button only after SKIP_AFTER, and line 463 clicks it only if it is not hidden. Remember a tap made while it is hidden and carry it out when the button appears, and lower SKIP_AFTER to about 0.6 s, which is enough to protect against a stray tap.
- Files: src/buddy/hatch.ts

### F12 (should) Arriving at a place
At the end of the flight the rock's rule line "Good hit: up to 3 gems" appears on top of the big place name while the name is still fading. For about 0.3 s two texts lie on each other.
- Fix: The HUD comes back at BEAT.back (1840 ms) while the name leaves only at BEAT.end (2140 ms), and traitLabel.update() (tutorial.ts line 711) is not held back by the flight. Fade the name out by 1840 ms, or pass null to traitLabel.update while the travel layer is still in the page.
- Files: src/ui/travel.ts, src/tutorial/tutorial.ts


## A new player

### N1 (must) Bench, next-place strip
The bar to the next place shows a false way. It is 95% full with almost no coins, then drops far back while the player earns.
- Fix: Two causes. The way is reckoned from lifetime coins, not the purse, and is capped at 0.95. And `lifetimeCoins > cost * 4` (meant for "after starting over") also becomes true in a first game once 240K has been earned, which switches the formula. Use coins / cost for bar and number, always write "29.3K / 60K", and show the same on the Journey card. If the kinder bar must stay, test for a real restart (a prestige count above 0) instead of the lifetime sum, never let it fall, and do not write a percent.
- Files: src/game/balance.ts:510 placeWay, src/ui/nextStrip.ts:37-46, src/game/engine.ts:382, src/ui/sheetMap.ts

### N2 (must) Bench, Vault introduction card
The big card "The Treasure Vault is open!" opens by itself between two hits of a Mega rock. It says "Here is your first one" above "x10" or "x11" keys, which the player has been collecting for 15 minutes.
- Fix: `calm` in hud.ts only checks phase IDLE, and a Mega rock is IDLE between its hits. Add `view.hitsDone === 0` and no weak spots waiting. Word it by count: "Your 11 keys open it." for more than one key, "Here is your first one." only for one.
- Files: src/vault/uiEntry.ts:164-165, src/ui/hud.ts:724-729 and 856

### N3 (must) Bench, Titan wake banner
The banner "Stage 2 is awake, The River Warden" slides over the top of the rock and the streak number while the timed weak spots of a Mega rock are waiting.
- Fix: The banner does wait in the voice queue, but the queue believes the rock lies still between two Mega hits. Pass `|| view.hitsDone > 0` and the weak-spot state to voice.rockOpen(). This also stops tips landing in a Mega rock. Keep the banner left of the streak pill and below the strip.
- Files: src/ui/hud.ts:862 voice.rockOpen, src/titan/uiEntry.ts:161-164, src/ui/voice.ts

### N4 (must) Goals page while the egg is ready
The bench says "It is knocking! Hatch". The Goals page shows only the card "Warm Pip's egg, 15 of 16, It lies on your Level Road" with a pointing hand. Tapping the card does nothing, all other goals are gone, and the egg lies in the nest on the bench, not on the road.
- Fix: Word the card by state: unclaimed "It lies on your Level Road", warming "Crack rocks, 9 of 16", ready "Hatch your egg". Make the whole card a button that closes the page and does the same as the bar (Claim, bench, Hatch). Show the hand only when the tap does something.
- Files: src/game/firstGoals.ts case 'pip', src/ui/goalNow.ts FIRST_HOW.pip, src/ui/sheetGoals.ts:346 syncFirst

### N5 (must) Bench, hint on a Mega rock
The hint "Open your chest!" with its hand points at an empty spot, because the chest is hidden during a Mega rock. Tapping there strikes the rock.
- Fix: bench.css hides the chest with opacity 0, but boxOf() only rejects `visibility: hidden`. Add `visibility: hidden` to that rule, and skip chest, vault and nest hints while the shell has data-mega or data-frenzy.
- Files: src/tutorial/tutorial.ts:636 nudgeTargets and boxOf, src/ui/bench.css:226

### N6 (must) Bench, minutes 8 to 15
The longest dull stretch. Power, the main upgrade, is dead ("More at level 5"), and nothing names level 5 as the aim. The goal "Open a geode chest" then stands for minutes with no number and no bar. When the chest is ready, the bar still has no Open button.
- Fix: When Power is at its cap, make the bar's goal "Reach level 5" with the level bar (the 'level' case already draws one). Give the chest goal have/need = chestCharge of 60. When chestsReady is above 0, change it to "Your chest is ready" with an Open button. If it is still long, move the cap from level 5 to level 4.
- Files: src/game/firstGoals.ts case 'chest', src/ui/objective.ts:178-215, src/ui/objective.ts waiting(), src/game/balance.ts:231 POWER_CAPS

### N7 (should) Bench, Claim of Pip's egg
The bar says "Claim Pip's egg", but Claim opens the level 2 reward with coins and a key. Then the bar says "Claim Pip's egg" again and wants a second tap.
- Fix: act('level') always takes claimable[0]. Claim all open levels in one scene that ends with the egg (the Collect 2 scene of the road already does this), or claim level 3 directly when the first goal is 'pip'.
- Files: src/ui/objective.ts:181, src/ui/hud.ts:199-202

### N8 (should) Level Road and level 2 reward
The road promises 700 coins for level 2, but the card pays 1,200 coins and a key. It also gives "+1 skill point, Now open" while the Skills button is still boarded up, and nobody says what a key is for.
- Fix: Take the numbers on the road from the same function that claimLevel pays with. Hide skill point and key on the card until Skills and the Vault are on the board (onBoard), or caption them: "Key: opens the Vault, soon".
- Files: src/ui/sheetMap.ts (Levels tab), src/ui/hud.ts:199-202, src/ui/rewardScene.ts

### N9 (should) Journey and first place card
After the 6 s bar is gone, the awake Titan is hard to find. Journey opens on Basalt Cliffs ("A Titan sleeps here") although the awake one is at Riverbank. On Riverbank the big green button is Travel, and the fight sits behind a small face.
- Fix: Open Journey on the place whose Titan is awake. Show Fight as the green button for any open place with an awake Titan and Travel beside it as the second button. Put a small "Awake" flag on that island.
- Files: src/ui/sheetMap.ts:330-345 (Fight only when `here`, else Travel), src/ui/sheetMap.ts:268 reason

### N10 (should) First lesson, last step
Pip says "Tap Claim. The coins buy more Power." while the goal on the bar may pay gems, not coins.
- Fix: Choose the sentence by the reward of the goal shown: coins "The coins buy more Power.", gems "Gems are for new hammers. Save them." That also explains gems at the first chance.
- Files: src/tutorial/tutorial.ts:380

### N11 (should) Gems and boarded-up buttons
Gems pile up to 300 and more in the first 15 minutes with no use. The boarded-up dock buttons and the coin pill give no answer to a tap. The one text that explains gems, "Save them for new hammers", runs over the edge of its plate at 320.
- Fix: Text "Hammers open at place 3", with max-width and one allowed line break in .toast-body b. A tap on a boarded button should shake it and say when it opens ("Hammers: place 3", "Skills: soon"). Coin pill: "Coins buy upgrades and places".
- Files: src/ui/hud.ts:124, src/ui/chrome.css:320-349 (.toast-body b nowrap), src/ui/dock.ts

### N12 (should) Skills, first pick
The tag "Good first pick" lies over the title "Keen Eye" when the card text takes two lines. It still says "first" after the first pick.
- Fix: Place the tag above the card (bottom: 100% with a small overlap) or give .is-guided 12 px more top padding. After the first skill, hide the tag or say "Good next pick".
- Files: src/ui/skills.css:120-121, src/ui/sheetSkills.ts:110

### N13 (should) Egg on the reward card and goal bar
The level 3 card, the goal bar and the Goals card show a yellow sun-gear face for the egg, not an egg. The Level Road shows a real egg, and the Pip that hatches looks different.
- Fix: Use the egg picture of the nest in all three places until Pip has hatched, and buddyIcon only after that.
- Files: src/ui/goalNow.ts FIRST_ICON.pip, src/ui/objective.ts:236, src/ui/rewardScene.ts:392

### N14 (should) First sell or cut offer
"Cut for 3,800" reads like a price to pay. A timer runs while a new player must read a title, two buttons and two more lines for the first time.
- Fix: Write "Cut: win 3,800". Start the timer only from the second offer on. On the first, show just "Hit the green to win. Nothing to lose."
- Files: src/ui/recutPanel.ts:71

### N15 (should) Bench from streak 8 on
A strong pulsing red haze lies over both sides and the foot of the room for almost the whole session. Red looks like danger, and it hides the place, the hammer and Pip.
- Fix: Use warm gold or orange instead of #FF2E1A. Let the haze flare for about 1.5 s when a streak step is reached, then fall to at most 0.15 alpha. The flame on the hammer already shows the streak.
- Files: src/render/fxAtmosphere.ts:53-60 drawMoodEdges, src/render/renderer.ts:1005

### N16 (should) Bench, two messages at once
Messages lie on each other. "Boost used up" fades in over the plate "Basalt Cliffs". "HAMMER MASTERY" stays through the next strike and over the offer. "+5 gems" sits against the word JACKPOT.
- Fix: Send the place plate away while any line of the voice is shown (`voice.busy()` in the is-away test). Take the mastery plate away at the next strike. Keep the gem label below the grade word.
- Files: src/ui/hud.ts:675 (banner is-away), src/ui/voice.ts, src/ui/fxCelebrations.ts


## The look

### L1 (should) 1. Dock on the bench, always on screen
The five dock tiles are glossy candy plastic in blue, red, orange, violet and green, while the bar, frames and plates round them are wood and brass. The Crystals tile is saturated violet at all times, though the guide keeps violet for Epic finds and Amethyst Grotto. It draws the eye before the Crack button's neighbours do.
- Fix: Keep one colour for each tile but make it an inlay: walnut body #5C2F17 to #9C5A2A with the brass ring, and the colour only as a felt dish of about 44 px behind the icon. Crystals takes teal #0A4F52 #12857D #2CC4B0 instead of violet, Journey sapphire #2F86F0, Hammers ember #A83A08 #F5761F, Skills brass, Goals green. CSS only.
- Files: src/ui/chrome.css line 1015 to 1019 (.nav-map, .nav-shop, .nav-skills, .nav-shelf, .nav-goals: --k1, --k2, --k3) and the #hud .nav-btn background below it

### L2 (should) 2. Bench, the first hammer (Power 1 to 9)
The mallet every new player holds is a render with a flat drawing on top. The two copper bands are straight parallelograms with dark vector outlines: they do not follow the round barrel and stand off its top edge. The orange arrow rune lies like a sticker over the three carved staples of the model, so two motifs collide in the middle of the head.
- Fix: Model the dress in Blender on the wood hammer: two copper hoops with rivets bent round the barrel, and a rune cut in and inlaid with amber in place of the staples. Export both as two overlay cells in the same camera as wood.webp and wood_turn.webp. dressMallet then draws the cells, and code keeps only the soft pulse of the rune.
- Files: src/render/hammerDesigns.ts dressMallet, hoop and rune (lines 165 to 205), src/ui/mallet.ts malletPicture, art/hammers.py (the wood model)

### L3 (should) 3. Journey, Places
The painted ground is cut out by a plain jagged polygon with an even brown line on both sides, against an empty light blue. Between the places lie strips of white lumps that repeat and end in a hard straight edge at the sides. The mountain looks like torn paper, and the well-made islands and roads lose by it.
- Fix: Render one tileable cliff edge in art/lands.py, about 60 px wide, with rounded stones, moss and a lit upper left side, and lay it mirrored over both sides of the belts so the polygon cut is hidden. Render two cloud strips with soft ends and alternate them, mirrored every second time. Give the sky a slow gradient and two faint far peaks.
- Files: src/ui/sheetMap.ts edge() and belt() (lines 61 to 85), mountain() (stroke #59463f, 12 wide) and the jp-cloud strips (line 136), src/ui/map.css, art/lands.py

### L4 (should) 4. Hammers, the rack
The niche of the hammer in hand loses its material. A flat orange gradient with square lower corners covers the green felt, the brass arch and the brass foot, and a neon green box lies round it. The other nine hammers stand on brass feet in rendered niches; the player's own floats on a web tile.
- Fix: Leave the niche visible. Replace ::before by a warm lamp pool inside the arch (radial gradient #FFEBCC at 45 % to clear, foot not covered) and ::after by a brass ring in the arch's own shape with a soft glow. Keep the tick on the ledge as the sign for in hand. No new picture.
- Files: src/ui/shop.css .hs-cell::before, .hs-cell::after and .hs-cell.is-selected (lines 45 to 61)

### L5 (should) 5. Deep Dig, crystals in the rock
Crystals buried in the earth are the cabinet pictures with their display stands, so gold and stone pedestals with gems and white stars stick in the dirt, the same one three or four times in a column. They fill the whole cell at full brightness while coins, ore and dynamite sit in a heap of soil. They look pasted on.
- Fix: Add one vein piece for each of the crystals in VEIN_CRYSTALS to art/dig.py: the gem without its stand, tilted, its foot in the same soil heap as peek-gem, two variants so neighbours differ, no star. Use them for the peek and keep the cabinet picture for the flight and the prize.
- Files: src/dig/uiBoard.ts line 205 (peek takes crystal/<name>), src/dig/uiFx.ts line 700 and src/dig/ui.ts line 628 (flight of the same picture), art/dig.py

### L6 (should) 6. Buddies, not found yet
Every buddy still to hatch is a pure black cut-out on cream. Sixteen of them make the hardest contrast on the page, hide the very things that make a buddy worth chasing, and break the rule that black belongs to Primordial.
- Fix: Show them as carved walnut: tile ground #5C2F17, figure as a mask of the still filled with #2A1710, a 1.5 px light edge #D8924A at the upper left, and a faint pool of the rarity's colour behind. The ring in the rarity's colour stays. CSS mask on the same picture.
- Files: src/ui/buddies.css line 8 (.bd-pic.is-shade img: brightness(0), opacity 0.86)

### L7 (should) 7. Goals, tab Pass
The weakest page of the menus. Prizes are flat icons on flat teal cards with a thin line, the shelf is a plain gradient band, the first card starts in the middle so the left third is empty black, and a second flat gem hovers over a drawn disc below. The Goals tab, the gift shelf and the Level Road beside it all have rendered objects.
- Fix: Put the road prizes (road_gems, road_double, road_key, road_skin, road_chest) on the shelf at 72 px instead of icons, each on land/base_brass, and use the rendered gift shelf as the plank. Drop the teal cards. Reduce the first spacer to 16 px while level 1 to 3 is next. The chosen prize below stands on base_pedestal at 120 px.
- Files: src/pass/ (its css: .ps-shelf, .ps-plank, .ps-tile, .ps-dish, .ps-loot and .ps-rail::before, width calc(50cqw - 52px)), src/assets/land/road_*.webp and src/assets/gift/shelf.webp (ready to use)

### L8 (should) 8. Vault, opening a Rare
Rare is weaker than Common. The tide pool is a flat dark blue ellipse with an even light outline, the water on the walls is a mesh of thin grey wave lines over the bricks, and the drops are plain blue shapes. The Common beside it has a modelled crate, wood splinters and straw. Three of ten openings look like this.
- Fix: Render one pool in art/scene_front.py: a round brass basin with wet stones, deep sapphire water and a caustic pattern, plus a splash crown and three drops as glass. Code keeps the rings, drawn as light with soft ends and no outline. On the wall use one blurred caustic picture, two copies drifting against each other at 20 %, instead of strokes.
- Files: src/vault/scenes/rare.ts water() (lines 101 to 135: fill #0f4a9c, stroke 3 wide) and the light lines on the wall, art/scene_front.py (rare_drop, rare_glass)

### L9 (should) 9. Upgrade scene, the hammer becomes a new one (every big Power step)
The hammer that strikes is a flat drawing of three grey boxes and a brown bar with a thick outline, 300 px wide, next to the finest render in the game. At the second blow the hammer on the stand turns into one flat yellow shape. The biggest upgrade moment looks unfinished for exactly its three blows.
- Fix: Render a smith's sledge from the side with hammers_lib.py (dark steel, bright worn face, ash haft with leather) as hammer/smith.webp, 420 px, same anchor: middle of the face at (90, 210). For the heat, tint in two steps by multiplying and adding over the still at no more than 60 %, so grooves and stones stay readable.
- Files: src/ui/evolve.ts smith() (lines 120 to 147) and hot() (source-in with one colour), art/hammers.py

### L10 (must) 10. Flight to a new place (eight times in a game)
The reward for hours of play is the weakest scene. The island grows as a sticker with its thick dark outline over flat sun rays. Then come white cartoon clouds with vertical light blue bands at their edges. The lower half is an empty gradient. The label Gem-studded appears on top of the place name and covers the middle of it.
- Fix: First: hide .trait-tag and .trait-sign as long as a .tv node is in the shell, not just while tv-away is set. Then render three cloud puffs and one wide cloud bank with the workshop key light and use them for walls and banks. Render the island once without its outline for this flight. Fill the lower half with the place's own ground picture (land/N_ground), slightly dark, in place of the gradient.
- Files: src/ui/travel.ts CLOUD (line 19), arrive() and BEAT.back, which takes tv-away off while the name is still up, src/ui/travel.css .tv-air, .tv-sun, .tv-isle, .tv-wall, .tv-bank, src/tutorial/tutorial.css line 440 (the label is hidden only while #hud.tv-away), art/map_islands.py, art/lands.py

### L11 (must) 11. New place, the framed picture
The Titan's shadow that should pass behind the island never comes. The code asks for the picture titan/<number>, and no such file exists any more; the pictures are now head-N and trophy-N. The chip says that a Titan sleeps here, but nothing is seen, and the frame stands still for the whole scene.
- Fix: Use titan/head-N in both lines. The head pictures are cut off at the lower edge, so draw the shadow larger with its foot below the island's rim, and let it stop once and show two lit eyes (as the goal bar does for a sleeping Titan) before it goes on. Add a test that every name built from a number in src/ui/scenes has a file.
- Files: src/ui/scenes/place.ts line 107 (sprite(`titan/${tier}`)) and line 147 (art list)

### L12 (should) 12. Prestige scene
The Great Geode, the goal of the whole game, is half transparent. The peak hangs as a faded round picture in front of the workshop wall, the wall shows through mountains and shell, and the open geode is cut off at the top. The star shard in front of it is the 48 px symbol blown up, with a thick outline.
- Fix: Let the workshop wall open: draw land/peak behind the full width at full strength with the window frame of the place scene round it, and fade only its lower edge into the table. Render the shard once at 512 px as a cut sapphire star with a gold ring, no outline, and use it here and on the prestige sheet.
- Files: src/ui/scenes/prestige.ts summit() (lines 17 to 27, soft round mask) and the drawing of icon/shard, art/heart.py, art/lands.py (peak)

### L13 (should) 13. Chapter complete, place card and Titan win: the place egg
The same prize has three faces. On Chapter complete and on the place card the words Place egg stand beside a smiling sun with feet (the general buddy symbol), after a Titan win beside a flat brown drawn egg, while the scene above shows a jewelled blue egg in a nest. The hammer stand is shown as a hammer.
- Fix: Add placeEggIcon() that shows land/road_egg and standIcon() that shows hammer/shop_stand, both existing pictures, and use them in the three places. Delete the drawn egg in src/titan/ui.ts, or keep it only as the fallback for a missing picture.
- Files: src/ui/scenes/chapter.ts line 129 (hammerIcon, buddyIcon), src/ui/sheetMap.ts line 395, src/titan/ui.ts line 89 (EGG drawing) and line 298, src/ui/icons.ts

### L14 (should) 14. Titan card and Hall of Titans, The Grotto Heart
Her portrait is framed much smaller than the others. The other heads fill the brass ring; she stands small in the dark with her waist and both arms showing, and her face is about half as wide as the Glacier King's. At 64 px in the hall her eyes are barely seen. The boss of place 4 looks like the least important one.
- Fix: Render head-4 again closer in: crown at 5 % of the height, chin at 80 %, so the heart-shaped face is about 60 % of the width, with only the raised hand beside it. Lift her rim light a little so the crown stands off the dark ring. Same file name and size.
- Files: src/assets/titan/head-4.webp, art/titan_amethyst.py (the camera of the head picture)


## The code

### C1 (must) Titan card after starting over
How far you got against a Titan is kept when the game is erased. A brand new game offers "Go on from part 2" in a fight it never had, and so can skip the first part. By reading, loading another save from text goes through the same code and has the same fault.
- Fix: Give the Titan model a reset() that clears `reached`, sets `cracked` to false and drops `current`; call it in startFrom() so that erasing and loading a save both use it. Add a unit test: lose in part 2, reset, expect goOn to be [0,0,0].
- Files: src/titan/model.ts (createTitans: the map `reached` and the flag `cracked` live as long as the page), src/game/engine.ts (startFrom, used by resetSave and loadSave)

### C2 (should) Titan card, Fight button on a slow connection
After tapping Fight the card stays as it was for up to 1.8 seconds while pictures load, with no sign that the tap worked. If you close the card in that time and open the same Titan again, the fight begins by itself without a tap.
- Fix: Count openings: raise a number in show() and hide(), remember it before the await and return if it has changed; set `starting` to false in hide(). While waiting, put the Fight button in a busy state (pressed, disabled) and ignore the stage plates; also read `stage` and `slower` before the await and use those values.
- Files: src/titan/ui.ts (start(): `starting` and the check `if (!open || entry?.tier !== tier) return` after the await)

### C3 (should) Bench: Re-Cut offer and Gold Fever
Leaving the app for one second, for example to read a message, sells the crystal without asking and ends Gold Fever at once. The player comes back to a plain rock and has lost the choice and the rest of the Fever, with no word about it.
- Fix: For the offer: save() already writes the held coins as sold, so onHidden need only save and pause; drop releaseHeld() there and keep the offer for the return. For Fever: write its pay so far into the saved copy in the same way, freeze the timer while hidden, and end it only if the page is really closed or the player stays away for more than a few minutes. Test both ways: come back, and never come back; no double pay.
- Files: src/game/engine.ts (onHidden: endFever() and releaseHeld())

### C4 (should) Journey: Travel with a half-broken Mega Geode
If you travel after the first blow on a Mega Geode, the old rock comes along. The picture shows the Sandstone Canyon behind the violet Amethyst Grotto rock with "SMASH 1/3". By reading, that rock also still pays and gives crystals of the old place, although the bench says you are in the new one. An armoured rock after its first blow should behave the same.
- Fix: Keep the Mega and its blows but move it: for a touched rock change only tier, look and crystal to the new place and keep id, hitsDone, trait and pattern, so the picture and the pay fit the place. If the old rock is meant to be finished first, say so on the Travel button and do not change the place until it is open.
- Files: src/game/engine.ts (selectTier and moveToSelectedTier: `if (!untouched()) return;`)


## Sound by measurement

### K1 (must) Bench, banner "Titan is awake"
A 3.3 s monster roar plays over the bench whenever a Titan wakes. It is as loud as the rarest skin opening and covers the player's next blow. A player with several places open can hear it again and again.
- Fix: In announce() (uiEntry.ts line 138) stop using 'bossEnter', which belongs to the walk-in of the duel and the dig boss. Add a UI name such as 'titanWake' that plays that Titan's own titanGrunt or a short titanHeld at about -22 LUFS. The 'titan-woke' event already sets speaks({ titan }). End it when the next swing starts.
- Files: src/titan/uiEntry.ts, src/audio/sound.ts, src/shared/types.ts

### K2 (must) Bench, the three upgrade cards
Buying upgrades in a row is one of the loudest things in the game. Fortune adds a sharp hiss at every tap. Each upgrade has a single recording that only steps through three pitches, and it never backs off.
- Fix: In cues.ts, upLuck: move the four band-pass noises from 3300 Hz and up to about 1,500 to 1,900 Hz and cut their level by about 8 dB. Give upHammer, upLuck and upChisel three variants each. In sound.ts, play() applies weariness only for prio <= 3: include these three cues, or give the second and later buys within 1.6 s vol db(-5). Then bake again.
- Files: src/audio/cues.ts, src/audio/sound.ts

### K3 (must) Bench, the Cut or Sell offer after a great find
The chime that announces the offer sounds a full second before the offer appears. It lands on top of the crystal's own bloom, and on the "new crystal" fanfare when it is a first find. When the buttons come up there is silence.
- Fix: In sound.ts, case 'recut-offer', remove play('recutOffer', { delay: 0.6 }) and play it when the panel opens: in recutPanel.ts update(), at the change from closed to open, call sound.ui with a new name 'recutOffer'. Or time it from OFFER_REVEAL_SECONDS (1.5 s after the split) in engine.ts.
- Files: src/audio/sound.ts, src/ui/recutPanel.ts, src/game/engine.ts

### K4 (should) Buddy hatching scene
Most buddies call twice: once by an automatic timer before they have looked up, and again when they really look at you. The first call spoils the moment the scene builds to.
- Fix: In sound.ts, someone(), case 'buddyHatch', delete the line that plays buddyCall with delay FIRST_LOOK. Every cast file and generalScene in hatch.ts already sends 'buddyCall' itself.
- Files: src/audio/sound.ts, src/buddy/hatch.ts

### K5 (should) Titan fight
The Titan sounds like a loop. Every parry has the same two warning notes and the Titan cries out with one of three recordings, all at exactly the same pitch and weight.
- Fix: In someone() and ui() pass a small rate and level spread for titanHurt and titanGrunt (rate 0.95 to 1.05, vol 0.8 to 1), and about 1% in pitch for duelWindup so its meaning stays clear. Let titanHurt sound at every second or third heavy strike in an opening. Raise HURTS from 3 to 5 and GRUNTS from 2 to 4 in voices.ts and bake again.
- Files: src/audio/sound.ts, src/audio/voices.ts

### K6 (should) Bench, Sell button of the offer
Tapping Sell plays two different reward sounds in the same instant, a claim chime over the coin sale. Sometimes a third joins them. It sounds muddled and louder than it should.
- Fix: Remove sound.ui('claim') from the Sell button in recutPanel.ts (line 27): the payout event already plays 'sell' or 'recutBank'. Or add 'sell' and 'recutBank' to SPECIFIC in sound.ts, which silences the generic claim.
- Files: src/ui/recutPanel.ts, src/audio/sound.ts

### K7 (should) Bench, several rewards at once
News is meant to be told one after another, but anything due later than 2.6 s is dropped onto the same instant. With many rewards at once the fanfares pile into one blast.
- Fix: In jingle(), when `at` reaches the cap (now + 2.6, or floorUntil + 1), skip the cue if another news voice already starts within 0.4 s of that time. Give levelUp, eraUp and masteryStar a COOLDOWN of about 1 s so that several levels ring once.
- Files: src/audio/sound.ts

### K8 (should) Bench, a key is earned
Keys are now rare, but a new key sounds like any collected reward, and the sound comes as the key takes off. It lands on the Vault button in silence.
- Fix: In arrive(), move the sound into the 430 ms timeout beside pop(badge, ...) and use 'vaultKey', the brass key sound the Deep Dig already plays when a key lands.
- Files: src/vault/uiEntry.ts

### K9 (should) Settings on an iPhone
With the iPhone's silent switch on, the game should make no sound at all, and nothing says why. The Music and Effects sliders still look full.
- Fix: On touch iPhones and iPads add one small line under the Effects slider: "No sound? Check the silent switch." Do not force the playback session: it would stop the player's own music.
- Files: src/ui/sheetSettings.ts
