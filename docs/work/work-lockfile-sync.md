# work/lockfile-sync
- Status: merged
- Chat: account B, lock file repair
- Claimed: 2026-12-26 00:40 UTC. Last update: 2026-12-26 01:11 UTC
- Goal: make `npm ci` work again by bringing `package-lock.json` back in step with `package.json`.
- Files: `package-lock.json`
- Touches prices, saves, build or the game link: yes, build (development packages only)

## Handoff
- Merged 2026-12-26 01:11 UTC by account A into the shared branch, merge commit `1914d9f`. Nothing is left to do on this branch.
- Last commit: e2fda68 (the fix; this file follows it), pushed: yes
- Done: lock file regenerated with `npm install --package-lock-only`. `@types/node` 26.6.12 to 22.20.8,
  `undici-types` 8.9.0 to 6.21.0, header matched to `package.json`. All other package entries are unchanged.
- Not done, and the next step: account A has checked this branch. Merge it into the shared branch when the person says so,
  before `work/crystals-scroll`, which then takes in the shared branch and runs every test.
- Tests run by account B and their results: `npm ci` passed, `npx tsc --noEmit` passed, `npx vitest run` 598 of 598 (in three shards),
  `npx vite build` passed with 498 files. Account B ran no browser tests.
- Tests run by account A on `1534cca`, as it reported them: `npm ci`, the type check and 598 unit tests passed. Of the 44 browser
  tests 40 passed at first and two more when run alone. Two fail every time, from a Crystals screen scrolling fault that
  was there before this branch; `ee9910d` on `work/crystals-scroll` repairs it. Not tested: the two branches together.
- Decisions and why: `package.json` was kept as the source of truth, so only the lock file changed.
- Watch out for: this claim was written after the work, because pushing needed the person's go-ahead first.
