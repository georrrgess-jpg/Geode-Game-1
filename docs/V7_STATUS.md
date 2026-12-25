# Where the v7 update stands

Read this first when picking the work up in a new session. It is kept current at every milestone.

## Safe points
- **Last fully tested version:** commit `d12ac51` (502 unit tests, 23 browser tests, layout gate at seven sizes),
  tested 10:47 UTC on 25 December 2026.
- **On the game link:** wave 2, commit `d12ac51`. The link is only changed with a build that passed
  every test, so it always works, whatever state this branch is in.
- Commits named "Checkpoint (untested)" are automatic backups of work in progress. They may not
  build. The commits between them say what they are.

## Waves
| Wave | State |
|---|---|
| 1: scenery, smoothness, readable menus, pacing, first minutes, six skins, Titan rules | done, tested, on the game link |
| 2: break show, Gold Fever, streaks, Mega, meter patterns, Re-cut, Titan fights | done, tested, on the game link |
| 3 (last of the night): sound for everything new, Radiant crystals and the cart mole, up to five skins, the Coral Lagoon | being built since 10:50 UTC |
| Later: places 10 to 12, reward track, Map strips, place rules, hammer perks, buddies, vault show, Deep Dig, looks | ordered in `docs/v7/orders`, not started |

## How to carry on
1. `docs/DESIGN_V7.md` is the design, `docs/v7/orders/` holds one work order for each job,
   `docs/v7/BRIEF.md` the rules every builder follows, `docs/v7/REVIEWS.md` the findings behind them.
2. Finish the wave that was being built: `npx tsc --noEmit`, `npx vitest run`, `npm run test:e2e -- --trace off`
   (with `LAYOUT_FULL=1` for all seven sizes), look at the game at the sizes in the brief, commit, push, then
   update the game link (new pictures first, `index.html` last).
3. The shared types and hooks of the feel orders are in place (`docs/v7/lay_feel_contract.py` laid them; do not run
   it again). Any order that moves income must pass `tests/pacing.test.ts` without touching its windows.
4. Paths under `/tmp` in the orders belong to the session that wrote them; the helper scripts there
   (page helpers, picture sheets) are gone in a new session and are quick to write again.

## Keeping usage small
- At most four builders at once, then one shared review and one fixer (`docs/v7/build-lean.js`).
- Art is checked by the lead from one picture sheet, not by separate reviewers.
- Each wave is finished, tested, saved and put on the link before the next starts, so stopping after
  any wave leaves a complete game.
- All work stops at 13:00 UTC on 25 December 2026.
