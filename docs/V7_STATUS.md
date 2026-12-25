# Where the v7 update stands

Read this first when picking the work up in a new session. It is kept current at every milestone.

## Safe points
- **Last fully tested version:** commit `a7c4f74` (460 unit tests, 35 browser tests, layout gate at seven sizes),
  tested 09:14 UTC on 25 December 2026.
- **On the game link:** wave 1, commit `a7c4f74`. The link is only changed with a build that passed
  every test, so it always works, whatever state this branch is in.
- Commits named "Checkpoint (untested)" are automatic backups of work in progress. They may not
  build. The commits between them say what they are.

## Waves
| Wave | State |
|---|---|
| 1: scenery, smoothness, readable menus, pacing, first minutes, six skins, Titan rules | done, tested, on the game link |
| Titan pictures (part of wave 2) | done: `src/assets/titan`, not shown in the game yet |
| 2: break show, Gold Fever, streaks, Mega, meter patterns, Re-cut, Titan fights | being built since 09:15 UTC |
| 2b: Radiant crystals, cart mole, sound, vault, Deep Dig, five skins | ordered, only if usage allows |
| 3: new places, reward track, Map, place rules, hammer perks, buddies, looks | ordered, only if usage allows |

## How to carry on
1. `docs/DESIGN_V7.md` is the design, `docs/v7/orders/` holds one work order for each job,
   `docs/v7/BRIEF.md` the rules every builder follows, `docs/v7/REVIEWS.md` the findings behind them.
2. Finish wave 1: `npx tsc --noEmit`, `npx vitest run`, `npm run test:e2e -- --trace off`, look at the
   game at the sizes in the brief, commit, push, then update the game link (new pictures first,
   `index.html` last).
3. The shared types and hooks for wave 2 are in place (`docs/v7/lay_feel_contract.py` laid them; do not run
   it again). Start wave 2 with `docs/v7/build-lean.js` and the orders break-show, fever-streak, timing and
   titan-screen.
4. Paths under `/tmp` in the orders belong to the session that wrote them; the helper scripts there
   (page helpers, picture sheets) are gone in a new session and are quick to write again.

## Keeping usage small
- At most four builders at once, then one shared review and one fixer (`docs/v7/build-lean.js`).
- Art is checked by the lead from one picture sheet, not by separate reviewers.
- Each wave is finished, tested, saved and put on the link before the next starts, so stopping after
  any wave leaves a complete game.
- All work stops at 13:00 UTC on 25 December 2026.
