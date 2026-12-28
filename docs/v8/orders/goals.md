# goals: Goals and the pass, two tabs

Batch B4. Light on the machine. Builds on: wire, kit. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 4 and 6 for this job, then this.

**Goal.** Turn the Goals page from five menus in one into three goals and today's tasks, with the pass as its second tab.

**What the player feels:** three things to do, one of them nearly done, and a shelf of prizes filling up behind.

## Measured today
- 70 pieces of text, 23 buttons, 8 moving things; 631 of 1,741 px visible. It opens on a purple slab 240 px high about pass points the player has none of; the goal card starts at y 390 and its largest control is a dead "5 to go". A ready chest hides 900 px down.
- Daily gift, chest and level road repeat what the bench already shows. "Day 7: 40 waiting" does not say 40 of what.
- "8 days left" counts down on a pass that was finished on day two. The wallet shows gems although nothing is spent here.
- 40 claims an hour in the old game; four in the first 13 seconds.

## Tab "Now", 390x745, one view
```
y0    header 56    Goals                                  [x]
y56   TABS 44      Now | Pass         (gold dot only when a prize waits)
y108  COLLECT 56   "Collect all, 3"   gold; only when something is ready, else the list moves up on opening, never while open
y172  3 GOALS      each 84 high, gap 8: medal 52 | title 16 px, bar 8 px with "12 of 20" | prize chip 56
y452  TODAY        heading 16 px, then 3 rows of 64: same row design, prize = stamps
y690  one line     "New tasks tomorrow"
```
At 320x568: goals 72, Today scrolls inside the page. Landscape: goals left, Today right.
- **Rows.** Medal: the goal's own picture in a round brass frame (icon of what to do: hammer, blue rock, chest). The bar is a groove in walnut filled with warm light. The chip shows picture and amount, "40 gems" is read out in the label. A finished row turns gold and **is** the button; no "to go" buttons ever.
- **By themselves:** a goal finished on the bench pays itself: bar flashes gold, prize flies 700 ms to its wallet, bar flips to the next goal in 200 ms. Every fifth goal is a big one (medal with a ribbon, 3 times the prize) and is collected by hand with a 1.4 s scene: the medal is stamped, the prize leaps out.
- First ten goals one at a time in teaching order (the rule is in `wire`): then only one row shows, 120 px high, with its hand picture.
- Goes: pass slab, treasures, daily gift, chest, level road, up next, trophy totals, dividers.

## Tab "Pass": the stamp card
```
y108  HEAD 96      this season's name 20 px, its picture 88 px (a leather map case, brass corners)
                   "Level 7", bar, "120 of 300 stamps", a "?" of 44 px: how stamps are earned
y212  SHELF 236    one row of prize tiles 96x120 that slides sideways, snapping; the current one in the middle
                   shelf plank in walnut, brass number plates; reached ones gold rimmed with a tick
y456  CHOSEN 120   the tapped prize 96 px, name 16 px, what it does 13 px
y656  ACTION 60    "Collect all, 2" gold / "180 stamps to the next prize" text
```
- 300 stamps a level. Days left stand once, small, in the "?" card: "Ends in 8 days. What you have earned is paid out then." No countdown on the front.
- Deep walnut and gold with teal prizes: today it is the largest purple area of the game.
- Skins of the pass are shown on the stand, turning 8 degrees; keys at levels 5, 10, 20 and every 5 after.
- The sideways shelf: 30 tiles, all of one fixed width, only the 7 near the window exist; it never grows or jumps.

## The bar and the badge
`objective.ts` is yours in this batch: finish what `wire` began so that bar, page and dock agree. The dock's gold dot shows when the big goal, a daily task or a pass prize waits, and goes after a visit.

## Daily streak and gift
Leave the gift itself to `chest-gifts`; here only one line under Today when it waits: "Your gift is ready", tap opens it.

## Contracts
`page`, `button`, `meter`, reward frame from `kit`; the event `'goal-done' { auto }`, `waitingCounts` from `rules`; icons from `icons-a`; buddy portraits through `buddyPortrait`. Sounds `claim`, `countUp`, `passClaim`, `tabTick`.
Patch rows, never rebuild the page while it is open. 16 ms to open (80 today).

## Look at, to judge
Two seconds, then ask: what do I do next? What do I get? Count text: at most 22 on Now (three goals and three tasks included). The bench during ten minutes: goals pay themselves without stopping a strike.

## If time runs short
Leave out the medal stamping scene. Never leave out the tabs and rows that are their own buttons.

## Files
- Yours: src/ui/sheetGoals.ts, src/ui/goals.css, src/pass/ui.ts, src/pass/pass.css, src/ui/prizeStage.ts, src/ui/objective.ts, tests/pass.test.ts, tests/e2e/goals.spec.ts (new)
- Yours in this batch, shared later: `src/shared/types.ts`, `src/game/engine.ts`, `src/data/rewards.ts`, `src/main.ts`, `src/ui/hud.ts`, `src/ui/chrome.css`, `src/ui/drawers.ts`, `src/ui/objective.ts`, `src/ui/kit.ts, kit.css`, `src/styles.css`, `src/ui/icons.ts`, `src/ui/celebrate.ts`, `tests/e2e/geode.spec.ts`. Small edits, keep what others wrote.
- Not yours in this batch: rocks: renderer.ts; sound-core: sound.ts, cues.ts.
- Beside you work: skins-menu, sound-core, scene-primordial, rocks, skins-2. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-goals --emptyOutDir
E2E_PORT=4354 npx playwright test <your specs>
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.

**New end: everything finished by 04:15 UTC.** Fewer things, finished well. Do not re-read big pictures or logs.
Big goals (every fifth) keep medal, scene and collecting by hand but pay the normal prize: triple pay broke the pacing tests in every split tried.
