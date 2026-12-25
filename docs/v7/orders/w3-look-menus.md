# Work order W3 `look-menus`: one standard for every menu and reward screen

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`; `# audit:layout` in `/tmp/claude-0/s/834942362517/scratchpad/v7/findings.md`; the wave 1 `legible` report
(ask the lead) so you build on it; `src/ui/kit.css`, `kit.ts`, `chrome.css`, `drawers.ts`,
`icons.ts` and one sheet of each kind.
FIRST take fresh pictures at 390 x 745 and 320 x 568 of every menu in the build you are given
(Power, Fortune, Buddy, Hammer Shop, Skills, Crystals, Goals, Level Road, Map, Vault, Settings,
the Deep Dig camp and its three tabs, the chest, level-up, rank-up, new crystal and vault reveal
screens), tile them, compare with the list below, and correct the list before you start.
Needs merged first: wave 1 `legible` and `fixes-1`; wave 2 `vault-show`. No Blender.
Running beside you in wave 3 and owning their own sheets: `pass` (Goals), `map` (Map), `dig-depth`
(Deep Dig), `hammer-roles` (Power sheet's contents), `hammer-perks` (Hammer Shop cards), `buddies`
(Buddy rows). You give them the standard; you do not edit their files beyond the seam below.

## What is below a top mobile game today (from `/tmp/claude-0/s/834942362517/scratchpad/v7/director/menus1.png` and `menus2.png`), most seen first
1. **The main screen's lower half.** Three upgrade cards each carry seven things (name, level, help
   button, two numbers, caption, bar, next milestone, price) in 9 to 11 px type; the level-reward
   strip is a permanent orange bar; the five dock buttons each have their own shape of icon.
2. **Two header families.** Most sheets have a wooden bar with a round badge on the left, a teal
   name plate and a red close button on the right; the Vault and the Deep Dig have a dark bar with
   the close button on the LEFT and no badge.
3. **Four card surfaces with no rule**: cream paper, white table rows, teal glass, dark brown. The
   Power and Fortune tables look like a spreadsheet beside the rendered hammer above them.
4. **Five button looks** (green pill, gold pill, teal pill, cream, grey) with different heights,
   label sizes and corner shapes; disabled ones differ on every sheet.
5. **Three tab styles**: wooden plaques (Skills), gold pills (Deep Dig), round chips (Crystals).
6. **Content cut by the sticky footer** ("After that" on Power and Fortune, the last Rope row in
   the Dig) with a hard edge and no fade.
7. **Small captions**: Level Road reward tiles, the Dig's Depths rows, the skill tree labels.
8. **Sheets appear rather than arrive**: no shared opening and closing motion, and reward screens
   each have their own timing. The chest screen is the best thing here: use it as the benchmark.
9. The Map card in the reference picture shows empty labels; check whether that is the capture or
   a real fault, and tell the lead either way.

## Files you own
`src/ui/kit.css`, `kit.ts`, `chrome.css` (except the side-button and place-plate blocks, which are
`look-stage`'s), `drawers.ts`, `icons.ts`, `dock.ts` styles, `upgrade.css`, `skills.css`, `shelf.css`,
`road.css`, `rewards.css`, `celebrate.css`, `celebrate.ts`, `rewardModals.ts`, `rewardScene.ts`,
`rankUp.ts`, `sheetSettings.ts`, `sheetSkills.ts`, `sheetShelf.ts`, `sheetRoad.ts` (layout only; its
`tiles()` has a seam from `hammer-roles`), `src/styles.css` tokens.
Seam in the sheets you do not own (Goals, Map, Vault, Deep Dig, Hammer Shop): the header block and
the close button only, swapped for the kit's.

## What to build, in this order
1. **The kit** (`kit.css`, `kit.ts`), as tokens and five parts, each with one look and stated sizes:
   header (badge left, title, one counter, close on the right, 56 px), panel (one frame, one inner
   surface: cream for things to read, teal for things to choose, never white tables), card, button
   (primary green, reward gold, quiet teal, disabled; one height of 48 px, one label size, a pressed
   state that moves 2 px), tab (one style). Write the rules in a comment at the top of `kit.css` in
   ten lines so the other builders can follow them.
2. **One motion.** Sheets rise 24 px and fade in over 220 ms with a slight overshoot and leave in
   160 ms; the backdrop dims; content rows follow in a 30 ms stagger for the first six only.
   Transform and opacity only; with reduced motion a 120 ms fade. Opening a sheet never drops a
   frame on the stage behind (pause the stage's idle animations while a sheet covers it).
3. **The main screen's lower half.** Each upgrade card shows three things: the picture and name, the
   one number that changes (60 to 66), the price button. Level, bar and next milestone move to the
   sheet behind the card. The level-reward strip becomes a small chip beside the level badge that
   glows when a prize waits. Dock icons redrawn to one weight and one light direction.
4. **Apply the kit** to your own sheets, most used first: upgrade sheets' frame, Skills, Crystals,
   Level Road, Settings; then the header seam in Goals, Map, Vault, Deep Dig, Hammer Shop.
5. **Sticky footers** get a 24 px fade above them and lists end with enough padding to clear them.
6. **Reward screens to the chest's standard**: one stage (dark vignette, light from above, the prize
   on a plinth), one order of events (arrive, reveal, name, value flies to its counter, "Tap to
   continue" after 0.6 s), one set of timings for level-up, rank-up, new crystal, goal prize and
   chest. None blocks play for more than a tap, and several prizes queue into one screen.
7. Icons: every icon in `icons.ts` on one grid with one outline weight; replace any that reads as a
   flat sticker beside rendered art with a small rendered or shaded one.

## How to check
`npx tsc --noEmit`, `npx vitest run`. Build to `/tmp/claude-0/s/834942362517/scratchpad/v7/build-menus`; the same tiled pictures as at
the start, before beside after, at 390 x 745 and 320 x 568, and a spot check of every sheet at the
other five sizes: no overlap, clipping or truncated text, every tap target 44 px, every text 11 px.
Count of distinct button looks, tab looks and header looks before and after (target 4, 1, 1). DOM
nodes created by opening a sheet not above the starting build.

## Report
Your corrected list; pictures; the counts; the ten-line kit rules for the other builders; seam
lines; what is left.
