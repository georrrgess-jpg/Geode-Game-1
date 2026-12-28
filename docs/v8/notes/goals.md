# Goals: what others may need

- `isBigGoal(index)` (`src/data/rewards.ts`): goals 12, 17, 22 ... are big. They wait for `claimGoal`; every other goal pays itself.
- A task of today waits for `engine.pass.collect(id)`; the turn of the day or the season collects what was left.
- `openAt(1)` before the Goals drawer opens shows the Pass tab. `showHaul` (`src/ui/sheetGoals.ts`) is the short scene for prizes on a page.
- `icon/stamp` is used by `stampIcon` (`src/pass/ui.ts`) as soon as it exists; until then a stamp is drawn there.
- The season's picture: `art/pass_case.py`. Season names: `SEASON_NAMES` (`src/pass/data.ts`), one after the other.
- The pay of goals (`BIG_PAY`, `SMALL_PAY`) was chosen by running `tests/pacing.test.ts` for sixteen settings. That test jumps at the smallest
  change, so run it after any.
