# The late game: what an average player meets from minute 15 to hour 20, and after prestige

## How it was measured
`tests/diary.ts` lets the simulated player of `tests/pacing.ts` keep a diary: places, crystals, Radiants, Titans, eggs,
buddies, chapters, road prizes, forge steps. Three runs: seeds 12345 and 4242 over 20 hours, seed 777 over 24 hours with a prestige
at hour 14. `AIMS=1` is a player who follows the long aim (below) once every place is open; without it nobody follows anything.

## The five emptiest stretches (nothing but skins and small steps)
| Stretch | before | following the long aim |
| --- | --- | --- |
| hour 16:39 to 19:15 (seed 12345), 17:10 to 18:52 (4242) | 70 and 86, 103 min | at most 45 and 50 min |
| after prestige, 19:48 to 23:13 (777) | 106 and 96 min | at most 52 min |
| 13:33 to 15:09, newest chapter full | 77 to 96 min | an aim reached every 5 to 30 min |
| 15:44 to 16:39 | 55 to 82 min | the same |
| between late places: 5:00 to 5:49, 8:26 to 9:12 | 46 to 57 min | unchanged for the bot; the bar names a near aim after ten quiet minutes |

Longest time without any aim reached, seed 777: 145 min before, 57 min after (and that one lies at hour 7).
The simulated player always strikes and never strays, so these are differences, not promises.

Why it was empty: Titans, Radiants and crystals were used up as they came at the newest place, while the work left at the older
places, and the masteries of the other buddies, were never pointed at. After the ninth place the strip under the goal bar vanished.

## What was done
- **The long aim** (`src/game/aims.ts`, `src/ui/aimStrip.ts`): after the last place the strip under the goal bar names the
  nearest thing still open anywhere, with its count, and a tap leads there. Titan stages, last stars of a place, crystals,
  Radiant rows, buddy masteries, road prizes, Mastery Stars, gold times. It stays until reached, then prefers another kind. An aim of
  luck that takes far too long rests until something else has been reached. It pays nothing itself and writes nothing in the save.
- **One sentence** on the goal bar when the last place opens (after prestige too), and before that the name of a near aim, once, after ten minutes
  without anything new. Both borrow the bar for six seconds, only over the open bench.
- **Titans**: a best time for each Titan and stage with a bronze, silver or gold watch, in the hall, on the card and in the
  result (`src/titan/records.ts`). A Perfect takes 1 s off and a hit adds 5 s: raw time hardly depends on skill. A beaten
  stage says what a win pays today. After all 72 stars the hall counts the watches.
- **Feat eggs** were laid only at the next start of the game; now at once.
- **Round numbers of rocks** (every 500th from 1,000) get a line of their own over a quiet rock. No pay.

- **Prestige** is named once a visit on the goal bar, after three quiet minutes, when it would at least double all coins.

No price, pay, odds or key was changed.

## A fresh player on three saves (hour 3, hour 12, after a prestige)
They looked forward to the egg, and later to the next Titan stage, and understood the long aim. Fixed after that: from another place the line says
where to go ("Go to Riverbank: wake its Titan"), the place's card names a Titan close to waking before a missing crystal, prestige
is mentioned at the bench, and a tip no longer names a button that is called something else.

Not done, for somebody else:
- Power's "Coins per crack" is far below what a rock pays (streak, chips and rarity come on top).
- A goal's coin prize gets smaller on the way to an older place.
- Forging shows its price before what it brings.
- "Fortune, 0 of 10 stars" is explained nowhere on the bench.
- The hour before the seventh place is slow: Power costs much and adds little.

## Leaving the app, and travelling with a touched rock (C3 and C4 of round2.md)
- Hidden, the game stands still: a crystal on offer, the Re-cut wheel and a Gold Fever go on at the return. The saved copy counts them as paid
  (coins, gems, experience, records, the coin goal), the running game does not, so a killed tab loses nothing and a return pays once.
  Away for five minutes or more, they are sold and paid at the return (`AWAY_MS` in `src/game/engine.ts`).
- A Mega or armoured rock with blows on it, or a rock under a falling hammer, moves to the new place: place, look, stars and crystal change;
  number, seed, blows, trait, pattern and rarity stay. An armoured rock keeps its armour where such rocks are not found otherwise.
- `tests/fever.test.ts` expected the Fever to end when the page is hidden. It now expects the coins in the save and after a new start.
- Tests: `tests/away.test.ts` (short, long and no return, a second tab, travel after each blow).

## Round 3: hours 4 to 9, the hammer from long ago, the level past 60
- **Late Titans** (`wakeAt` in `src/titan/data.ts`): from the sixth place on stages 2 and 3 wake at 300 and 900 rocks instead of 100 and 300.
  An old save writes down once what it had awake (`kept` in the Titan section, `src/titan/save.ts`), and that stays awake.
- Longest stretch without an aim in twelve hours (`tests/diary.ts`, no crafting), before and after:
  seed 12345: 81 to 55 min, seed 7: 84 to 65 min, seed 99: 71 to 64 min. The two over an hour are at Royal Vault, from about 6:00 to 7:00.
- **Proposed, not built:** 400 and 800 rocks instead of 300 and 900. Same way of measuring: 46, 54 and 49 min.
  Also tried: 450 and 900 gives 53, 54, 52; 500 and 1,000 gives 42, 58, 50; 300 and 600 gives 69, 57, 51.
- After a prestige Power 10, 20, 30 and 40 are told in one line on the bench. The forging scene is for the first time.
- The badge on the bench counts on past 60 (level 60 with 40 Mastery Stars is 100), and the long aim says "Master level 100, chest".
