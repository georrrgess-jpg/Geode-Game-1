# work/lockfile-sync
- Status: ready to merge
- Chat: account B, lock file repair
- Claimed: 2026-12-26 00:40 UTC. Last update: 2026-12-26 00:46 UTC
- Goal: make `npm ci` work again by bringing `package-lock.json` back in step with `package.json`.
- Files: `package-lock.json`
- Touches prices, saves, build or the game link: yes, build (development packages only)

## Handoff
- Last commit: e2fda68 (the fix; this file follows it), pushed: yes
- Done: lock file regenerated with `npm install --package-lock-only`. `@types/node` 26.6.12 to 22.20.8,
  `undici-types` 8.9.0 to 6.21.0, header matched to `package.json`. All other package entries are unchanged.
- Not done, and the next step: wait for the other chat to check this branch and its own work, then review, and merge into the
  shared branch only when the person says so.
- Tests run and their results: `npm ci` passed, `npx tsc --noEmit` passed, `npx vitest run` 598 of 598 (in three shards),
  `npx vite build` passed with 498 files. Not tested: the browser tests (Chromium is not installed on this computer).
- Decisions and why: `package.json` was kept as the source of truth, so only the lock file changed.
- Watch out for: this claim was written after the work, because pushing needed the person's go-ahead first.
