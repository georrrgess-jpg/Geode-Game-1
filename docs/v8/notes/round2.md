# Round 2: what fresh critics found

Eight critics who built nothing judged the joined game (commit 3ebe4f4). Reports name a finding by its number.

| Branch | Findings |
|---|---|
| `claude/v8-buddy-home` | F10, F11 |
| `claude/v8-duel` | F8, F9 |
| `claude/v8-journey` | F6, F12 |
| `claude/v8-menus` | B2, B8 |
| `claude/v8-moments` | B5, F3, F4 |
| `claude/v8-play` | B1, B4, B9 |
| `claude/v8-skins-a` | F2 |
| `claude/v8-upgrades` | B3, B6, F5 |
| `claude/v8-vault` | B7, F1, F7 |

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
