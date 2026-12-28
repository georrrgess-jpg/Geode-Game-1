# claude/v8-fit
- Status: done, ready to merge. Part of the version 8 update (`claude-focused-lamport-p8itqt.md`), order `docs/v8/orders/sweep-fit.md`. Claimed 2026-12-28 04:25 UTC.
- Files: tests/e2e/{overlap,scroll,layout-gate,geode}.spec.ts, tests/css-scope.test.ts, and for repairs src/ui/ (not icons.ts), src/styles.css, src/shared/layout.ts, ui*.ts and *.css in src/{vault,titan,dig,pass,intro}, src/vault/scenes/.

## Handoff
- Tests: `tests/e2e/overlap.spec.ts` (cut-offs in motion, and a scripted evening at places 1, 5 and 8), `tests/e2e/scroll.spec.ts` (every list), with `clock.ts` (a clock in the hands of the test) and `fit.ts` (players, ways to every screen, the eyes).
- Short form, a minute and a half with three workers: `npx playwright test overlap -g 390x745 --workers=3`. Run it after every merge.
- Run: `npx playwright test overlap scroll` for two phones; `LAYOUT_FULL=1` for all sizes and ten minutes at 390x745; `FIT_ONLY=vault,hatch` for a part; `FIT_SHOTS=dir` for a picture of every fault.
- What may cross an edge is named in `fit.ts` (`AIR`): light, dust, wallpaper. Anything else there needs a reason beside it.
- Known exceptions, by design: a moment (`.mo`) draws a curtain over the stage, so what lies under it is not a neighbour; the sum of a crack has its row over the foot of the dish.
- One more, chosen for want of room: `MEGA GEODE!`, `GOLDEN!` and the grade of a blow may touch the crown of the rock for a moment, never its face.
- A hint (`.tut-nudge`) waits while something is being told (rule in `src/ui/bench.css`), and the evenings watch it.
- A track two pixels taller than its frame looks right and still scrolls: the pass came back with that, and only `scroll.spec.ts` saw it. After a change to a list, run it with `FIT_ONLY`.
- Open, in files of others: tall worn skins go under the header at the blow (`src/render/hammerSwing.ts`, `tune()`).
- Notch: `--in-l` and `--in-r` on `#shell` (`src/styles.css`) are what a notch takes of the shell itself. `.sheet`, `.rf` and `.vault-screen` keep clear by themselves; a page with a head or foot to the edge adds them. The bench gets them through `notch` in `src/shared/layout.ts`. Checked on every screen and reward by "the notch and the home bar cover nothing".
