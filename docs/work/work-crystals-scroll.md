# work/crystals-scroll
- Status: merged
- Chat: account A, Crystals screen scrolling
- Claimed: 2026-12-26 00:55 UTC. Last update: 2026-12-26 01:11 UTC
- Goal: the Crystals screen keeps one length while it scrolls; the test statement in the status file is corrected.
- Files: `src/ui/shelf.css`, `docs/V7_STATUS.md`
- Touches prices, saves, build or the game link: no

## Handoff
- Merged 2026-12-26 01:11 UTC by account A into the shared branch, merge commit `e2a7433`. Nothing is left to do on this branch.
- Last commit: ee9910d (the fix; the documents follow it), pushed: yes
- Done: rows on the Crystals screen are always laid out at their true height; the browser test statement in the status file is corrected.
- Not done, and the next step: merge when the person says so, then all 44 browser tests, then the game link.
- Tests run and their results: `every menu has a fixed length` passed at 320x568 and 844x390, the layout gate passed at 320x568,
  `tests/css-scope.test.ts` 3 of 3. The list kept one length at 320x568, 390x745 and 844x390. Not tested: the other browser
  and unit tests on this commit, and a real phone.
- Decisions and why: the browser setting that skips rows out of sight was removed instead of tuned, so the height can never be
  a wrong guess again. The cost is laying out at most eight small rows when the screen opens; that was not timed.
- Watch out for: the Vault's skin list (`.vs-card` in `src/vault/vault.css`) guesses heights the same way and changes by up to
  26 px while scrolling. No test covers it, and it is not changed here.
