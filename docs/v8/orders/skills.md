# skills: Skills: a tray of nine gems

Batch B3. Light on the machine. Builds on: kit, wire. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 4 for this job, then this.

**Goal.** Replace the skill tree by one tray of nine cut gems with one card and one button, learned in place in under a second.

**What the player feels:** nine burning stones; I touch one, I see what it gives, I press Learn, it lights up. Again.

## Measured today
- With points to spend every open stone gets a plus, a halo and a turning light: 27 of the 29 motions on a late save. Nothing is recommended.
- **The tree lies:** thick veins say "learn this to reach that", but the engine only asks for a level (`canLearn: open && at < max && points > 0`). The first row is at the bottom, so a newcomer reads three locked rows first.
- The picture is 40 px of art in a 60 px socket, 29 px at 320, in hues mixed with near-black. Rank is told four times.
- A rank costs a 1.7 s whole-screen show: 41 points take 100 s. "Now: Perfect zone at its normal width" is a box about nothing.
- "Skill learned!" is 485 px wide in 390.

## The page, 390x745, no scrolling
```
y0    header 56   Skills                         [4 points] [x]
y56   HEADS 40    Strike | Fortune | Workshop    16 px, ember / emerald / sky
y96   ROW 1 120   three stones of 84 px, name 13 px, rank dots 8 px      <- the first row is at the top
y216  ROW 2 120   under a 1 px shelf edge
y336  ROW 3 120   locked rows: one ribbon at the left, "Level 20", 24 px high
y456  CARD 200    parchment, 16 px at the sides
        [stone 56]  Steady Hand                    20 px
                    Makes the Perfect zone wider   13 px
        +0%  ->  +4%                               26 px, green on the right
        [ Learn, 1 point ]                         green, 56 px
```
320x568: header 48, heads 28, rows 3 x 88 (stone 60, name 13), card 176, button 48. Landscape: tray left, card right.
Columns, rows from the top: Strike = Steady Hand, Heavy Blow, Combo Master; Fortune = Keen Eye, Appraiser, Treasure Hunter; Workshop = Scholar, Fever Heart, Buddy Trainer (`src/data/skills.ts`; its rank 0 texts go, use `now -> next` numbers).

## Stones
Light renders, one at a time beside the three heavy orders, ten minutes in all (nine, 256 px, `skillgem/gem_<id>.webp`, all in the one pack `skillgem-gem`, at most 14 KB each): one cut gem in a brass claw, front view, its symbol engraved and filled with light. Nine different cuts, so the shape alone tells them apart: round, square, hexagon in Strike; pear, oval, kite in Fortune; shield, cushion, star in Workshop.
Colours on walnut velvet `#2A1710`: ember `#FF7A2E`, emerald `#1FCB74`, sky `#2FB4F0`. Three states from one picture: rough grey stone (one shared picture `skillgem/gem_rough.webp`), dim gem (rank 0, brightness 55 % through a dark overlay), lit gem with an inner glow picture whose opacity grows per rank. Mastered: gold claw (`skillgem/gem_claw.webp`) and one slow gleam.
No veins, no plus badges, no dial, no "0/13".

## One call only
The selected stone has a 3 px white ring. On opening select the cheapest useful one: lowest rank in the first open row; ribbon "Good first pick" until 5 points are spent. A stone that could be learned shows one still 10 px glint, nothing that moves.

## Learning, 650 ms, in place
0 the point chip flies from the header to the stone (180 ms). 180 the gem flashes, turns a quarter and swells to 1.12 (250). 430 the next dot fills, the number counts up, the colour runs out over the shelf as light for 220 ms. The button is live from 150 ms; hold to learn on every 260 ms; each rank sounds one note higher (`learn`).
Whole-screen show only at the first rank ever and at mastery: 1.6 s, skip at once, its own per colour: Strike a rain of ember sparks and an anvil ring, Fortune a tree of light with falling leaves, Workshop three great gears that lock. Words slam in through `slam()`.

## Card texts
One verb line, two numbers: `now -> next`. Mastered: a gold line "Mastered: +20%", no button. Locked: "Opens at level 20. You are level 5". No points: slate button "Level 12 gives a point", tap shows the road.
A 44 px "..." in the card's corner once a point is spent: a sheet "Start over? All 12 points come back." with "Reset, 100 gems".

## Contracts
`engine.learn(id)`, `canLearn`, `skills` view as today; no rule changes. Keep nodes, patch only what changed: 8 ms a learn, 16 ms to open (76 today). Journey opens this page with a stone chosen: `openSkills(id?)`, which passes `stone` through the drawer's open options; `buddy-home` owns `drawers.ts` and adds that field.

## Look at, to judge
Page in colour next to the bench: it must be the most colourful screen of the game without a second green button. Count: at most 24 pieces of text (nine names included) and 3 motions. Learn 10 ranks on film: under 4 s held down.

## If time runs short
Leave out two of the three mastery shows (use the ember one in each colour). Never leave out hold to learn and the nine cuts.

## Files
- Yours: src/ui/sheetSkills.ts, src/ui/skills.css, art/skill_gems.py (new), src/assets/skillgem/ (new), tests/e2e/skills.spec.ts (new)
- Yours in this batch, shared later: `src/ui/kit.ts, kit.css`, `src/styles.css`, `tests/e2e/geode.spec.ts`. The test "the whole skill tree is in sight" in `tests/e2e/layout-gate.spec.ts` describes the old tree: replace that one block. Small edits, keep what others wrote.
- Not yours in this batch: buddy-home: types.ts, engine.ts, balance.ts, debugHook.ts, rewards.ts, main.ts, hud.ts, chrome.css, drawers.ts, objective.ts, celebrate.ts; break-rare: renderer.ts; icons-a: icons.ts.
- Beside you work: buddy-home, break-rare, scenes-forge, buddies-b, icons-a. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-skills --emptyOutDir
E2E_PORT=4348 npx playwright test <your specs>
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
