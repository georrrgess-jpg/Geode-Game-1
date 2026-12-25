# Work order W1 `legible`: every word readable, nothing cut, and a gate that keeps it so

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`, then the whole of `# audit:layout` in
`/tmp/claude-0/s/834942362517/scratchpad/v7/findings.md` (it names files, lines, evidence and fixes) and its tools in
`/tmp/claude-0/s/834942362517/scratchpad/v7/audit/layout/` (`audit.js`, the tour scripts): reuse them.

## Goal
The player asked many times for no overlapping, cut or unreadable text. The review found that the most
important buttons in the game carry cream words on near-white gloss (1.1:1 to 1.5:1), that a leaked vault
style paints brown boxes on the Level Road, that Deep Dig text is 9 px, and more. Fix all of it, and add an
automatic check so it cannot come back.

## Files you own
- `src/styles.css`, `src/ui/skills.css`, `src/ui/road.css`, `src/ui/upgrade.css`, `src/ui/sheetUpgrade.ts`,
  `src/ui/shelf.css`, `src/ui/shop.css`, `src/dig/ui.ts`, `src/dig/uiCamp.ts`
- `src/dig/dig.css` except looping animations; `src/vault/vault.css` lines 240-260 (the unscoped `.is-*` rules) only
- `src/ui/goals.css`: only `.is-side`, `.gq-loot`, `.gq-prize`
- `src/ui/chrome.css`: only `.topbar`, `.topbar::after`, `.artisan .dot`, `.streak*`, `.toast*`, `.recut*` and the
  `.nav-btn .dot` rule. Another builder is editing the animations in this file and a third the place plate
  (`tier-chip`): small edits, re-read just before each one.
- new: `tests/e2e/layout-gate.spec.ts`, `tests/css-scope.test.ts`
Not yours: `src/shared/layout.ts` (write to your notes file what NEWS_TOP and the streak or hammer position should
become), `src/ui/hud.ts` except the level-up toast text, `src/ui/dock.ts`, anything in `src/render`.

## What to do
1. Every finding in `# audit:layout` with severity 5, 4, 3, then 2. Where a fix lives in a file that is not yours,
   write the exact change to your notes file.
2. One `.btn-wait` style for "locked but reachable" (dark teal inset well, cream text with outline, a gold fill
   showing progress through `--p` from 0 to 1). Put it in `styles.css` and use it in the files you own (skill shelf,
   Claim on the shelf, hammer prices, Deep Dig). List the places elsewhere that should use it (vault Open 10, chest,
   quest "to go") with the exact lines.
3. Buttons: gold, green, teal, red and slate must all read at 4.5:1 or better for text under 18 px and 3:1 for larger,
   measured on real pixels, while staying glossy, warm and rich. No flat grey buttons.
4. The gate: `tests/e2e/layout-gate.spec.ts` opens the main screen and every sheet or screen the tour reaches, at
   320x568, 390x745 and 844x390 (the full seven sizes when the variable LAYOUT_FULL is set), and fails on text under
   11 px, text clipped by a parent, two visible texts overlapping, a tap target under 43 px, sideways overflow and
   contrast under 3:1 where the background is a plain colour or gradient. Keep it under 90 seconds in total. Do not
   run the whole e2e suite: run your own file only.
5. `tests/css-scope.test.ts`: fails on any selector in `src/**/*.css` that is only a state class.

## How it must look
Same warm gem workshop: honey wood, brass, cream, deep teal, jewel colours. A player should feel that everything got
crisper, not that it was redesigned. Look at each screen before and after, at 390x745 first.

## How to check
`npx tsc --noEmit`, `npx vitest run`, your gate; pictures of every changed screen at 390x745 and 320x568 and the
landscape ones you touched. Build to `/tmp/claude-0/s/834942362517/scratchpad/v7/build-legible`.

## Report
Finding by finding: fixed, noted for the lead, or wrong and why. Picture paths. What the gate still reports.
