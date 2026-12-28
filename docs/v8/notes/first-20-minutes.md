# The first 20 minutes, minute by minute

One game from an empty save on a fake clock, played by a script (the player of `tests/e2e/newcomer.spec.ts`): it strikes
near the green, misses often, buys what it can pay and spends no skill point. A person lands more Perfects and is faster.
Every run differs a little. "Aim" is what the goal bar said longest.

| Minute | Aim | Arrives | Level, Power |
|---|---|---|---|
| 1 | Land 3 Perfect hits, crack 5 geodes, coins for Power | Goals, next place | 2, 4 |
| 2 | Land a Perfect hit | Crystals | 2, 5 |
| 3 | Land 3 Perfects in a row | | 2, 6 |
| 4 | Land 3 Perfects in a row | Fortune | 2, 7 |
| 5 | Land 3 Perfects in a row, hatch the egg | Level Road | 3, 8 |
| 6 | Land 3 Perfects in a row | | 3, 8 |
| 7 | Coins for Fortune | Buddy card | 3, 8 |
| 8 | Coins for Fortune | | 3, 9 |
| 9 | Coins for Fortune, hit 5 Jackpots | Chest | 3, 10 |
| 10 | Hit 5 Jackpots | | 4, 12 |
| 11 | Reach a x7 streak | Daily gift | 4, 12 |
| 12 | Land 25 Perfect hits | | 4, 13 |
| 13 | Land 25 Perfect hits | Skills | 4, 13 |
| 14 | Land 25 Perfect hits, reach level 5 | Vault | 4, 15 (its limit) |
| 15 | Reach level 5: more Power | | 4, 15 |
| 16 | Reach level 5: more Power | | 4, 15 |
| 17 | Reach level 5, reach a x7 streak | | 5, 17 |
| 18 | Reach a x7 streak, hatch the second egg | | 5, 17 |
| 19 | Hit 5 Jackpots | | 5, 18 |
| 20 | Hit 5 Jackpots | | 5, 18 |

Before the changes to N6 the same script saw "Reach a x7 streak" for seven minutes on end and "Hit 5 Jackpots" for five,
and never read of level 5. Now a goal that has not moved for twenty rocks lets the next one have the bar.

(Since round 3 the bar says "Save for Basalt Cliffs" where the table reads "Reach level 5".)

Still open: a player who seldom lands a Perfect keeps "Land 3 Perfects in a row" for four minutes (3 to 6), because the
first ten goals come strictly in order. The next place costs 60K and the purse holds under 10K after 20 minutes of this play.
