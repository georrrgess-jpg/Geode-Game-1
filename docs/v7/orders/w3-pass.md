# Work order W3 `pass`: the free expedition pass, on the Goals screen

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`; `docs/DESIGN_V7.md` sections 3.3, 3.4 and 5.10; in `/tmp/claude-0/s/834942362517/scratchpad/v7/findings.md`,
`# audit:meta`: "The expedition pass as drafted stops after about 15 minutes a day", "Goals stop
growing", idea 5, and in `# audit:layout` "Quest reward numbers are pressed onto the bottom edge of
their tile". Then `src/pass/types.ts` and `save.ts` (they exist), `src/ui/sheetGoals.ts`,
`src/ui/objective.ts`, `src/data/rewards.ts`, and how the vault is wired as a model
(`src/vault/model.ts`, its seams in `engine.ts`).
Needs merged first: wave 2 `titan-screen` and `radiant-mole` (their events feed the pass) and wave 1
`first-minutes` (`objective.ts` `urgent()`). The three prize skins come from `prize-skins`; until
their catalog rows exist a skin level pays 5 keys instead and says so in the code, not on screen.

## Files you own
`src/pass/model.ts`, `src/pass/data.ts`, `src/pass/ui.ts`, `src/pass/pass.css` (new);
`src/ui/sheetGoals.ts` and its CSS; `tests/pass.test.ts`.
Seams: `engine.ts` (create the model beside the vault and Titans, feed it the events below, `Engine.
pass` in `src/shared/types.ts`), `objective.ts` (one `urgent()` entry: a pass prize to claim),
`src/pass/types.ts` (you may extend it; the save shape is frozen except that `weekly` and `week` stay
unused).

## Rules (`data.ts`, every number a named export)
- Opens at artisan level 8. A season is 28 days from a fixed local calendar start
  (`season = floor(local days since 2026-01-05 / 28)`); the sheet shows "N days left" and no other
  timer anywhere.
- 30 levels of 100 xp. Sources: every claimed goal 8 xp; a Titan rank won 60; a Deep Dig boss 10; a
  full Radiant row 80; a new place unlocked 50; each of the three "Today" quests 25, 35 and 45. Long
  sessions therefore gain about 2 to 3 levels an hour and a short daily visit about 1.
- "Today" quests: three a day, drawn by a seed from the date (so a reload shows the same), from a
  table of at least twelve that ask for PLAY, not waiting: "Land 3 Jackpots in one Gold Fever",
  "Reach a x15 streak", "Catch the cart mole", "Win a Titan fight", "Bank a three-cut Re-cut", "Find
  a Radiant", "Clear a Deep Dig boss". Only quests whose system is open for this save are drawn.
- Rewards, all visible from day one: level 3 `compassrose`, level 12 `windchime`, level 30
  `rocketfist` (`RewardKind` 'skin'); the other levels alternate keys, gems, a chest, 2x coins for 30
  cracks, growing gently; past level 30 every further 100 xp gives 1 key.
- Season end: every earned and unclaimed prize is paid by itself on the next launch with one calm
  card listing them; the three skins join the dust craft list (`pass.retired`, `deps.craftable`); xp
  and claims reset. Nothing is lost by missing days and nothing says the player is behind.
- The daily gift becomes the first free step of the day on this screen (the existing daily logic and
  events stay; only where it is offered changes).

## The screen (`sheetGoals.ts`, `pass/ui.ts`)
One screen, top to bottom: the pass bar (a horizontal track of level tiles that scrolls, the three
skin levels larger with the skin's picture, the current level centred, a Claim button on any earned
tile and "Claim all"); the three goals; the three "Today" quests with their xp; the daily gift tile.
The section title is "Goals", the daily ones "Today". Before level 8 the pass bar is a single closed
strip: "Expedition pass opens at level 8". Tapping a skin tile opens the vault's preview of it.
Claiming a level is a small celebration in place (the tile flips, the prize flies to its home); a
skin gets the vault's reveal. No new dock button, no pop-up on launch, at most one red badge for the
whole screen.

## How to check
`npx tsc --noEmit`, `npx vitest run` with `tests/pass.test.ts`: xp from each source once; level
maths; quests fixed for a date and never from a closed system; a claim pays once; season rollover
pays unclaimed prizes, retires skins and resets; a save from before loads with the pass closed or
open by level; changing the device clock backwards never pays twice. Build to `/tmp/claude-0/s/834942362517/scratchpad/v7/build-pass`;
pictures of the screen at level 5 (closed), level 9 with one prize to claim, level 30, and the
season end card, at the seven sizes; no overlap or clipped text, reward numbers inside their tiles.

## Report
Numbers; the simulated levels per hour for the pacing player; pictures; seam lines; what is left.
