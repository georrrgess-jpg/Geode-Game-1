# Goals: what others may need

- `isBigGoal(index)` (`src/data/rewards.ts`): goals 12, 17, 22 ... are big. They wait for `claimGoal`; every other goal pays itself.
- A task of today waits for `engine.pass.collect(id)`; the turn of the day or the season collects what was left.
- `openAt(1)` before the Goals drawer opens shows the Pass tab. `showHaul` (`src/ui/sheetGoals.ts`) is the short scene for prizes on a page.
- `icon/stamp` is used by `stampIcon` (`src/pass/ui.ts`) as soon as it exists; until then a stamp is drawn there.
- The season's picture: `art/pass_case.py`. Season names: `SEASON_NAMES` (`src/pass/data.ts`), one after the other.
- Big and small goals pay the same rate again. `tests/pacing.test.ts` jumps at the smallest change of goal pay, so run it after any.
- A goal's news waits while anything stands in front of the bench (`benchHidden` in `src/ui/hud.ts`) and while a reveal is queued. A new full-screen
  scene must be added there. `objective.telling` is true while the bar is gold (1.3 s); passive reveals wait for it.
- The longest wait at the Power maximum, on 20 seeds over 11 hours: median 9.7 minutes with this pay (5 seeds above 11), 9.9 with larger prizes for big
  goals (6 above 11). The test's three seeds are under 11, but one seed says little: a median of several would be the steadier guard.
- A test that puts a goal into a save must give it its `target`, or an older, lower one counts and it is paid on loading.
