# Work order W1 `first-minutes`: the opening is played, not watched, and never hides a reward

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`, then all of `# audit:first20` in
`/tmp/claude-0/s/834942362517/scratchpad/v7/findings.md` (each finding names files, lines and pictures; the
pictures are in `/tmp/claude-0/s/834942362517/scratchpad/v7/audit/first20/`). Then read `src/tutorial/tutorial.ts`,
`spotlight.ts`, `src/intro/intro.ts`, `cinematic.ts` and `src/ui/objective.ts` in full.

## Goal
A new player's first minute decides whether they stay, and a returning player's first two seconds
decide whether they play today. Today the film lands the best blow for you, the first rock you crack
is a grey Common, the tutorial darkens the very rewards it teaches, the Claim button is dimmed while a
prize waits, and every launch replays four seconds of film. Fix those. Existing saves must see no
change except the faster way in.

## Files you own
- `src/tutorial/*` (TypeScript and CSS)
- `src/intro/*`
- `src/ui/objective.ts`
- Seams in `src/game/engine.ts`, targeted edits only (another builder is adding Titan seams near
  `createVault` and `globalMult`; stay away from those lines): the tutorial rock forcing at about
  lines 627-628, and one new method described in item 4. `src/game/balance.ts` belongs to the
  `economy` builder: if you need a constant changed there (`TUTORIAL_RARE_ROCK`), give the lead the line.
- `src/shared/types.ts`: only the additions named in item 4 and item 7, through the lead if he prefers.
Not yours: `hud.ts`, `dock.ts`, `celebrate.ts`, anything in `src/render`, CSS outside your folders.
Where an item needs a HUD change, write the exact lines for the lead.

## What to build, in this order
1. **Never dim the rock or a reward.** Every tutorial step that asks for a strike lights the whole
   stage and the meter as one soft-edged area with no outline ring (today thin rings slice the hammer,
   the place sign and the meter). No dimming at all while the phase is SWINGING or SPLITTING. The
   UPGRADE step waits (`'wait'` scene) until the phase is IDLE and the coins have landed, then dims
   and lets POWER bounce once. One glow on the target button, kept 6 px inside the screen; the hand
   points at the centre of the word CRACK, not at the flame counter. The coach card must sit on clean
   wood: fade the three upgrade cards out completely until the step that teaches them.
2. **The Rare lesson belongs to its step.** Force the guaranteed Rare when the tutorial step is the
   rarity step, not on rock 4 (`engine.ts:627-628`), so "Blue seams mean Rare" is on screen while that
   rock is whole and its break is fully lit.
3. **Claim is taught as an action.** The last step lights the goal pill AND its Claim button
   together, the hand points at Claim, the text reads "Goal done! Tap Claim", and there is no Next
   button: the step ends when the coins fly into the wallet. The first goal handed to a new save is
   always "Crack 5 geodes", so it is done exactly there, and its coin prize covers Power level 3.
   (Goal tables are in `src/data/rewards.ts`, owned by `economy`: do this by pinning the first goal
   from the tutorial side, as `PinnedGoal` in `storage.ts` suggests, or give the lead the line.)
4. **The player's own tap lands the film's blow.** For a first launch only: the film stops with the
   hammer raised at about 6.5 s and a large pulsing "Tap!" on the geode. Each of three taps lands a
   blow on the film's great geode (no needle, cannot fail), each splitting more light, the third
   bursts it and the logo rises out of that break. Then PLAY. If the player does nothing for 4 s the
   hand appears; after 8 s more the film finishes by itself. The film's heart crystal is the player's
   first find: after PLAY the first bench rock is already announced as theirs. Keep this inside
   `src/intro`; the engine needs no new state for it. With reduced motion: one tap, a cross-fade.
5. **Returning players are playing within 2 seconds.** A save with `totalCracks > 0` opens straight
   on the living title with the logo and PLAY visible on the first frame: no "Tap to begin" gate, no
   film (the film stays available from Settings; give the lead the line for the Settings button). The
   one tap on PLAY also starts the audio. Under PLAY, one line with the nearest prize, from the
   engine's own getters: "12 cracks to your chest", "Daily gift ready", "Place 3 is 34% saved".
   Measure: from the first frame to a swingable bench in 2 s or less with one tap.
6. **New saves meet the interface one piece at a time.** For a save that starts after this change
   (mark it with a tip id through `engine.markTip('v7-staged')` at creation; every existing save
   counts as fully revealed), start with only the stage, CRACK and Power. Then, each with a 1 s
   slot-in and sound, and each announced by the objective bar rather than a pop-up: after rock 6 the
   goal bar and Crystals; artisan level 2 Skills; 25 cracks Fortune; level 3 Buddy; 40 cracks Deep
   Dig; 60 cracks the chest; 5 minutes the Vault and Hammers; before place 2 is affordable the Map.
   Implementation: `tutorial` sets `data-reveal` classes on the shell (`show-fortune`, ...) and its
   own CSS hides the pieces that are not yet revealed; nothing else in the HUD changes. A piece that
   becomes urgent early (a chest is ready) is revealed at once. Save progress through `markTip` ids
   so a reload never re-hides anything.
7. **The first finds are celebrated in the lesson.** On the first rock add one coach line: "New
   crystal! Find all 6 here for +10% coins". (The NEW stamp and the flight to the Crystals tab are a
   render job for wave 2; do not build them.)
8. **`objective.ts`: one attention channel.** The bar shows the single best next thing in this order:
   next place affordable; a goal done; a level prize; a chest; the daily gift (offered here on a first
   day, never auto-opened: give the lead the `hud.ts` line that stops the auto-open at
   `NEWCOMER_SECONDS`); 5 or more vault keys. When none applies and no goal is above 50%, show a slim
   "Next: Sandstone Canyon 34%" line whose bar fills on a square-root scale so early saving shows.
   Export `urgent()` so later features (Titans, the pass) can add entries; keep the hard-coded
   `[1..8]` place lists out (use `MAX_TIER`).

## Rules
- Plain short sentence-case words, no dashes, text 11 px or more, tap targets 44 px or more, and no
  overlap or clipping at the seven sizes in the brief, in every tutorial step.
- `window.__SKIP_INTRO__` and `skipTutorial()` keep working exactly as today: the end-to-end tests
  depend on them.
- The intro must still work with its pictures missing or slow.

## How to check
- `npx tsc --noEmit`, `npx vitest run`.
- Build to `/tmp/claude-0/s/834942362517/scratchpad/v7/build-first`, and with the helpers in the v7 scratch folder
  play a NEW save from the first frame to the end of the tutorial at 390 x 745 and at 320 x 568,
  taking a picture at every step and during every break (the scripts in `audit/first20/` show how).
  In every picture: the rock, the crystal, the payout word and the flying coins are at full
  brightness; nothing is sliced by a ring; Claim is lit when a goal is done.
- A save with cracks: time from first frame to the first accepted swing, and the picture of the title.
- An existing save (use the mid-game one from `tour.cjs`): every HUD piece is visible at once.

## Report
What is done of the eight items; the step-by-step pictures; the measured time for a returning
player; every line you need changed in files you do not own; anything that felt wrong when played.
