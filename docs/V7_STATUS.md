# Where the v7 update stands

Read this first when picking the work up in a new session. It is kept current at every milestone.
The rules for working beside other chats are in `CLAUDE.md`; preferences and handoffs are in `docs/HANDOFF.md`.

## Safe points
- **The game link today:** version 10, commit `c4475dc`, since 30 December 2026, 01:06 UTC. See `docs/V10_STATUS.md`; what follows is older.
- **Last tested version:** merge commit `e2a7433`, 26 December 2026, which holds `work/lockfile-sync` and `work/crystals-scroll`.
  `npm ci`, the type check, 598 unit tests and the build (498 files) passed. Browser tests: 44 of 44 in a trial merge of the same
  files, then 43 of 44 after the push. The version before it is `0cee8e3`.
- **Correction, 26 December 2026:** this file used to call `0cee8e3` fully tested. It was not. All 598 unit tests passed,
  but the final round ran only 32 of the 44 browser tests: the script that split them skipped the 12 written inside
  loops or groups (`layout holds at`, `scrolling`, `the vault fits at`). The same script tested `20751a4`.
- Those 12 ran on 26 December on an identical build: 10 passed, 2 failed (`every menu has a fixed length` at 320x568 and
  844x390, the Crystals screen). Commit `ee9910d` on `work/crystals-scroll` fixes both. It is on the shared branch,
  but not on the game link yet.
- **Open: `a break makes no canvas` fails now and then on a busy machine** (in 2 of 3 full rounds on
  26 December; alone it passed 4 of 4). Both failures were the same: on the first hit after loading, one small picture in
  `Object.render > drawParticles > drawOne` is painted during the break instead of before it. It should join `src/render/rehearsal.ts`.
- The layout gate at 390x844 failed once on a busy machine (contrast of a "2x coins" toast) and has passed since.
- **On the game link:** the build of `0cee8e3`, every file compared with it, so it still has the Crystals fault. From now on
  the link is only changed with a build that passed all 44. `LAYOUT_FULL=1 npx playwright test --list` shows them; compare the count.
- Commits named "Checkpoint (untested)" are automatic backups of work in progress. They may not
  build. The commits between them say what they are.

## Waves
| Wave | State |
|---|---|
| 1: scenery, smoothness, readable menus, pacing, first minutes, six skins, Titan rules | done, tested, on the game link |
| 2: break show, Gold Fever, streaks, Mega, meter patterns, Re-cut, Titan fights | done, tested, on the game link |
| 3: sound for everything new, Radiant crystals and the cart mole, five skins, the Coral Lagoon | done, tested, on the game link |
| 4, the last hour (21 lanes): cradle and light, brass meter, impact, living places, upgrade cards, menu kit, reward scenes, vault show, Titan arenas, Deep Dig bosses, Titan Knuckle and Rocket Fist, expedition pass, place arrival and Map, hammer perks, place rules, buddies' high five, crystal museum, Level Road, title screen, their sounds | done, see the safe point |
| Later: places 10 to 12, Titans 9 to 12, more Deep Dig depth, pacing over several seeds | not started |

## Known and open
- **Nobody has heard the new sounds.** Levels, lengths and spectrograms were checked, not the sound itself.
  iPhone vibration and the feel of a Titan's Perfect also need a real phone.
- **Pacing is green on its chosen seed, with thin margins.** Most other values of the constant in `rockDice` miss a
  window, those looked at by a few percent. Averaging the pacing tests over several seeds would be sturdier. Any new income
  (places 10 to 12 above all) should start there.
- Radiants pay x2 and start at place 3; the order asked for x3. The prestige divisor is 16M (was 12M);
  `shardFloor` in the save keeps the shards older saves had already earned.
- The cat still pays gems; folding it into the mole is described in `docs/v7/notes/w2-radiant-mole.md`.

- Wave 4, open ends the builders named: `src/save/cloud.ts` has no merge rule for the expedition pass; hammer perks
  and high fives add a little live income (about 1%) that the pacing player does not see; the Map's small prizes at
  25, 50 and 75% are not built; frame rate was never measured on a real phone.

## Rules learnt in wave 3
- The host holds 512 files in one version. `ART_FILES` in `vite.art.ts` keeps us at 498 by putting the smallest
  pictures into the page, and the build fails above 512.
- After changing a cue, stem or instrument run `node sfx/bake.mjs` and commit the pack files, or the old mix keeps playing.
- What each builder left behind (cue names, debug hooks, open ends) is in `docs/v7/notes`.
- New skins come from `art/skins3.py`; `art/lagoon.py` draws the ninth place and its crystals.

## How to carry on
1. `docs/DESIGN_V7.md` is the design, `docs/v7/orders/` holds one work order for each job,
   `docs/v7/BRIEF.md` the rules every builder follows, `docs/v7/REVIEWS.md` the findings behind them.
2. Pick the next orders (nothing is half built). Before every change of the link: `npx tsc --noEmit`, `npx vitest run`, `npm run test:e2e -- --trace off`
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
- All work stops at 13:00 UTC on 25 December 2026. (That stop was for this push only. It is over.)
