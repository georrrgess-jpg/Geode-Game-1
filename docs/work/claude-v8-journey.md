# claude/v8-journey
- Status: finished. Helper branch of the version 8 update (`claude/focused-lamport-p8itqt`), merged there by the leading chat.
- Files: the orders `journey` (Places, Levels, travel) and `goals` (Now, Pass) in `docs/v8/orders/`; small edits in shared files.

## Handoff
- Done: both orders. Notes for others: `docs/v8/notes/journey.md`, `docs/v8/notes/goals.md`.
- Tested on the merged branch: tsc, all unit tests with pacing, the browser tests of both screens, the layout gate at seven sizes.
- Open: `renderer.prepare` during a trip needs a hook from `main.ts`; ten `land/<n>_life` pictures are not shown; no skins among the pass
  prizes; a big goal pays the normal prize (larger ones broke the pacing tests); not tried on a real phone.
