# The way to place 2 (round 3, new 3)

The price stays at 60K. Measured with `tests/pacing.ts`, digs off, because the dig opens only at the third place.
Minutes to place 2 of a beginner with a wide aim (0.18), seeds 12345, 777, 4242, 99, 2024:

| Buys | Minutes |
|---|---|
| every upgrade that can be paid (thrift 2) | 30.8, 29.3, 31.3, 30.9, 31.7 |
| only what costs up to 8 % of the place (thrift 0.08) | 13.1, 13.3, 15.5, 13.8, 14.2 |

So the dear upgrades cost the time, not the price. At 45K the first of the two still needs 25 to 28 minutes.
The whole of `tests/pacing.test.ts` was run at 45K to 56K in steps of 1K, and at 58K: at every one of these prices at least
two of the windows that stood before broke (45K: the longest lull, minutes at the Power maximum, the hammer rack, the longest
wall, digging against cracking). A lower price needs other numbers moved with it.

What was done instead: until place 2 is bought, neither the bar nor the large card in Goals asks for an upgrade above 8 % of
its price, and once Power waits for a level both say "Save for Basalt Cliffs" with purse and price (`src/ui/goalNow.ts`).
The card of such an upgrade can be bought with one tap as ever, but it stays quiet: no green, no arrow, no pulse, no idle hint
(`tooDear` in `src/game/balance.ts`). `tests/pacing.test.ts` holds the second player of the table to 20 minutes.
