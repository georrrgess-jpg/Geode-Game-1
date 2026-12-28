# upgrades
- Stage: `src/render/upgradeAnswer.ts` owns how hammer, rock and lead answer a buy; it hooks into `renderer.ts` in four places (import, `benchLift` in `hammerPose`, `benchHop`/`benchSwing` in `drawBuddyAt`, `benchHeat` after `drawStageHammer`). Keep them when that file is rebuilt.
- Buddy home: the sheet shows the lead's portrait and mastery at Buddy 20. "All buddies" beside Details opens the buddies page once one is owned. `leadForm` in `upgradeShow.ts` is the place to swap in own portraits.
- Goals: a claimed goal no longer rings the rock, and its gems start at the Goals button (`fxCelebrations.ts`).
- Clean-up: `.up-boom`, `.up-ring`, `.up-stamp`, `.upcard.bought`, `.up-glint`, `swing-ico`, `spin-ico`, `jig-ico` in `chrome.css` and the `.up-body`, `.up-hero` family in `styles.css` have no user left.
- Buddy level brings nobody and changes no look (eggs do), so the sheet no longer says so. `leadPicture` in `upgradeShow.ts` gives the lead's `buddy/<id>_still`; card and sheet use it, `buddyPortrait` can replace it. Left with the old promise: `SECOND_BUDDY`, `BUDDY_FORMS` and "A new buddy joins!" in `src/ui/text.ts` and the `buddy` reveal in `celebrate.ts`; check whether anything still shows them.
- Cards on shells up to 600 px high have no room under the number: the gain stands where the name is while the number rolls (`upgrade.css`). `.up-window` and `.up-plate` must stay positioned that way if `stage` rebuilds the card.

## After round 2 (B3, B6, F5)
- `rockPays` in `src/ui/text.ts` is the one way a screen says what a rock pays. It asks `crackWorth`, as the engine does.
- A chest or a gift shows its prizes on its own page. The bench must not celebrate them again: payouts of source `chest` or `daily` do not fly, their keys do not float, and their boost carries `onPage`.
- Fortune sells its stars on the card, one a tap, until all ten are there.

## L9, N14, K3, K6
- The sledge is `hammer/shop_smith` (not `hammer/smith`): under that name it loads and leaves with the hammer room. Script: `art/hammer_smith.py`. `CROWN` in `evolve.ts` says where each old hammer is struck.
- The first offer of a save shows no clock (`recutOffer.waits`); left alone it sells after 20 seconds, so the bench never stands still. The tip `v8-cut-asked` remembers it; a save that had the coach's tip `recut` or has cut before is not new.
- `recutPanel.ts` rings `recutOffer` as the buttons come. The coins ring from the payout alone: `sell`, `recutBank` for a win taken home, `recutWin` for the last cut.

## W1, W5, W13
- While the blade runs, `recutPanel.ts` makes the cards and the menu `inert`. `pointer-events: none` on a row is not enough here: `.pressable` switches every button inside on again.
- A purchase answers in this order: the card (level where the name stood, the number lands, a light of its own kind: `MOVES` in `upgradeShow.ts`), then its owner on the bench after 0.26 s (`benchPush` and `benchGrow` bring the hammer forward). A goal it finished waits: `AFTER_BUY_MS` in `hud.ts`, `afterBuy` in `fxCelebrations.ts`. Quick buys keep only the number.
- The empty wheel: a cut chosen in the moment it was offered never planned its stones. The wheel now plans them itself, and paints them again when a picture arrives late.

## Round 3
- Re-cut: `armed` on the dial says when the needle is 0.35 rad before the green. The three doors a tap comes through (CRACK, the rock, the key) ask `tooEarly` first; the engine itself still takes a tap from 0.18 s. In the engine the rule failed 10 pacing tests, because the player tested there misses on purpose at 0.4 s and every later second then falls differently. The unchanged game fails as many when he misses at 0.5 s: those windows hold for one exact timing only.
- Power late in the game: pay is rounded to three figures (`niceCoins`), so a level of half a percent often adds nothing at all, and "+70M" would not be true. `growsAt` finds the level that does; card and sheet name it. Whether such a level should pay is a question of pay, and open.
- Gems of a fifth segment are kept back in `hud.ts` (`fromCard`) until the first is home. The strip to the next place counts what the purse shows.
- A new hammer bought on the bench: `EVOLVE_AFTER_MS`; `hushHammer` keeps the small answer away (after a prestige there is only a line, so the hammer does answer).

### Tried and taken back: every late level pays
- The rule: from Power 101 (the first where a level can vanish) `ceil5(v + half a unit of the third figure)` instead of `niceCoins(v)`: strictly more at every level, never less than today, at most 0.5% more. It goes into `crackValue` and into the value of a rock in `engine.ts`, where one plain hit must not be rounded twice. Card and sheet then show a fourth or fifth figure only where the two numbers would read the same.
- Its own tests passed; one pacing test did not: "puts up no wall once only Power is left to buy", 41 minutes against 35 for its one seed.
- That number is mostly luck. Longest wait in thirty hours for the seeds 12345, 777, 4242, 7, 42, 99: today 34.6, 40.6, 27.7, 34.1, 31.1, 35.8 (mean 34.0); with the rule 41.5, 34.7, 51.1, 28.1, 40.9, 27.6 (mean 37.3). Two of six seeds are above 35 today as well. Whoever takes it up needs a decision about that test first, for example a mean over several seeds.
- Low phones hide `.up-effect`, so there the value line names the level itself ("Lv 224: 124M", `later` in `UpgradeText`). On small phones on their side it stands on two lines from 640 px wide; below that the card has no room and shows the number alone.
