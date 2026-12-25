The titan-woke and titan-result events now carry `rank: 1 | 2 | 3` (src/shared/types.ts). `medal` in titan-result is the rank for a win, 0 for a loss.
Health 44 at rank III lets a good player finish after 17 to 18 of 24 spots, so only 1 or 2 drifting pairs are seen; health 50 at rank III (one number in src/titan/data.ts) still lets the 60 ms script win everywhere and shows 3. Not changed: the rule was frozen.
tests/rewards.test.ts (tutorial Rare rock) and tests/pacing.test.ts fail in the tree from other orders' work in progress; the committed pacing suite passes on this engine.
