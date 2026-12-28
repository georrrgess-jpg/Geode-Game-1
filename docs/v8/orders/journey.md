# journey: One Journey: Places and Levels

Batch B5. Light on the machine. Builds on: wire, kit, icons-a. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 4 and 5 for this job, then this.

**Goal.** Join Map and Level Road into one page with two tabs that climb the same mountain, easy to read and never changing height.

**What the player feels:** I am climbing. I see where I stand, what comes next, and the top.

## Measured today
- Road and Map contradict each other: the Map climbs, the road falls over a blurred 300 % copy of the Map's picture, so level 19 at Amethyst Grotto walks over sandstone into the sea.
- One or two stops visible: window 371 of 745 px, header 188, footer 72. Twelve folding cards: the list jumps from 2,731 to 9,155 px.
- A plain claim blocks 0.8 to 1.1 s on a busy machine (the whole sheet is rebuilt) and then opens a full screen for two Power levels.
- Map: nine places in 3,975 px, two buttons visible, each card eight rows, "Pays 100% of your best place", 28 endless motions; a tap on an island travels at once with no look first.
- Around 120 texts of 11 px on the road; future prizes grey with padlocks; claimed stops rewrite their price (level 2 promised 350 coins and later reads 2,500).

## Page
Header 56 "Journey", tabs `Places | Levels`, opened by the dock (last tab), by the level badge (Levels) and by the next-place strip (Places).

## Places
```
islands 150 px art on a winding path, 132 px apart in a zigzag, nine in about 1,250 px; opens with you in the middle; the peak with the Great Geode at the top
each: name 13 px, five stars 12 px, a Titan medal plate standing on the island, your pin
CARD at the foot, 176 px, for the tapped island:
   Basalt Cliffs, 20 px       stars bar, "14 more rocks to star 3"
   one reason, 16 px          "Titan awake" / "2 crystals missing" / "Best for gems" / "New here: the mole"
   five chapter ticks 24 px   crystals, stars, Titan 1, Titan 3, Radiant row (tap: what they are, prize at 3 and 5)
   one button                 Travel / Fight / Unlock [coin] 800K / slate "300K short"; where you are: "You are here" as text
```
A tap selects, never travels. "More" (44 px) holds crystals and rock kinds. Only the current and next island move. The next one carries a ring of progress; the ones after it stand in mist with a silhouette of the ONE new thing they bring.

## Levels
- **Up.** Level 1 at the bottom; opens with you at 70 % of the height and glides 260 px in 450 ms. Header row 64 px: badge 52, "Level 19", title 13 px, one XP bar 14 px with the picture of level 20's prize at its end.
- **Fixed height from the first frame:** 60 stops x 104, 8 gates x 72, 160 for the master road: 6,976 px. Only stops within 700 px of the window exist, placed by transform.
- **Path** 34 px of packed stone with brass kerbs in the land's stone; walked part molten gold `#FFC83D` to `#F08A1C`; the badge and the lead buddy stand on it.
- **Lands** match the time a place really opens: 1-4, 5-7, 8-11, 12-15, 16-20, 21-27, 28-36, 37-41, 42-60. Tiles `land/<n>_ground` from `journey-lands` (same batch): 780x1100, this land and its neighbours only, 72 px of mist between; without them the land's flat colour. Gates: a rope bridge with a carved sign.
- **Side rail** 28 px wide with 44 px of touch: nine land gems and a dot for you; tap or drag jumps, with the name in a bubble.
- **Stops: shape says kind.** Plain round stone 64; upgrade square brass tile 68; chest crate 72; skill teal hexagon 72; hero pedestal 96 with 92 px art and two slow rays (hammer, skin, egg, bench); crown hero with laurel and title badge. Future ones in full colour, never locked or grey. Words 16 and 13 px on the free side.
- States: ahead still; next: its ring fills with XP; ready: lifts 4 px, gold rim, a glint every 2.4 s, "Collect" 112x44; collected: 70 % size, green tick, no words, no amounts.
- Tap a stop: a card of at most 260x150: name, what it does, "Level 24, about 40 minutes" from the player's own last levels.
- Floating at the foot only when useful: "Next hammer: 1 level" (jumps), "Back to me", "Collect 2".
- **Collecting.** Plain: on the road, no pop-up: stone sinks 6 px (90 ms), prize pops 1.0 to 1.35 (160), arcs away (420), tick stamps (140); the next can be collected at once. Hero: the prize fills the stage at 220 px, one line, one button that uses it (Equip, Spend point). New land: a 1.6 s climb, once. Collect all: lowest first, 90 ms apart, at most 1.2 s, then one card. Patch only the stop, the count and the gold line.
- Past 60: "Master level 61", stops go on, every fifth a chest, every tenth a hero.

## Travel
The scene between places stays under 2.2 s and may be skipped at once; it now starts from the island and ends on the bench (`renderer.prepare`).

## Contracts
`engine.chapter(place)`, `roadExtra`, `view.nextPlace` from `wire`; `titanPortrait` from `titan-screen`; `openSkills(id?)`; sounds `roadStep roadStamp placeSeal`. Icon names from `icons-a`; road pictures `land/road_<kind>` from `journey-lands`, else icons. Two lines in `hud.ts` `handle()` (`'upgrade'`, `'milestone'`) belong to `upgrades`.

## Look at, to judge
Levels 1, 5, 19, 30, 46, 63: five stops visible at 390x745, three at 320x568. Height the same before and after every action. A stranger says in one sentence what each tab is for.

## If time runs short
Leave out the master road beyond a text, then the time estimate. Never leave out: upward, fixed height, collecting on the road.

## Files
- Yours: src/ui/sheetMap.ts, src/ui/map.css, src/ui/sheetRoad.ts, src/ui/road.css, src/ui/journey.ts, src/ui/journey.css (new), src/ui/travel.ts, src/ui/travel.css, src/ui/rankUp.ts, tests/rewards.test.ts, tests/e2e/journey.spec.ts (new)
- Yours in this batch, shared later: `src/shared/types.ts`, `src/game/engine.ts`, `src/data/rewards.ts`, `src/main.ts`, `src/ui/hud.ts`, `src/ui/chrome.css`, `src/ui/drawers.ts`, `src/ui/objective.ts`, `src/ui/kit.ts, kit.css`, `src/styles.css`, `src/ui/icons.ts`, `tests/e2e/geode.spec.ts`. Small edits, keep what others wrote.
- Not yours in this batch: vault-ten: renderer.ts; upgrades: balance.ts, celebrate.ts.
- Beside you work: upgrades, vault-ten, titan-1, titan-2, journey-lands. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-journey --emptyOutDir
E2E_PORT=4360 npx playwright test <your specs>
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.

## Added after a review of the base: must all be true before this order is done
1. Unpaid road prizes from `LevelRoadInfo.extras` (levels 42, 44, 47, 50, 53, 55, 57, 60) stand on the road. Where the ordinary prize of that level is
   already claimed, stop, card and collecting show ONLY the new prize, never the old one again (level 60 save with every level claimed).
2. `claimLevel(42)` and `claimLevel(55)` lay an egg and return `[]`: the player still sees what they got (the egg in the nest; the hammer step for forging),
   both when collected one by one and by "Collect all".
3. `mergeRewards()` keeps two different skins apart (key by skin id), as it does for hammers.
4. Unit tests for 1, 2 and 3.

## The pictures are here (this replaces the numbers above)
`src/assets/land/` is in the folder: 9 lands, 2 living things each, 6 bases, 19 prizes, gate, peak, mist. Read `docs/v8/notes/journey-lands.md` first.
- Each gate needs 136 px with the seam in its middle, not 72: the stops, gates and master road take 7,488 px, not 6,976. Fixed from the first frame, never growing.
- Draw order: lands, road, mist, gate, stops. The road is at x 195 (of 390) within 55 px of every seam.
- Prizes large enough to read; no boxes of text over the lands: let the pictures be seen.

**New end: everything finished by 04:15 UTC.** Fewer things, finished well. Do not re-read big pictures or logs.
