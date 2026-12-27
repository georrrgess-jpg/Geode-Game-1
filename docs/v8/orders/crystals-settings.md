# crystals-settings: The crystal shelves and a small settings page

Batch B6. Light on the machine. Builds on: kit, icons-a. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 4 for this job, then this.

**Goal.** Make the crystal collection a lit cabinet one loves to look at, and shrink Settings to one screen.

**What the player feels:** my collection, behind glass, in good light. And: where is the sound switch? There.

## Measured today
- A new player meets "0/6" ten times, "???", "Mythic", "1 in 208": failure in numbers. It opens on the hardest crystal of the place. Nine chips at the top and the same nine places again as shelves: 2,028 px.
- Crystal pictures `oasis-heart`, `dusk-sovereign`, `solar-crown` are cut at the top; Epic plinths are all purple.
- "1 more find to the bronze star (+0.1% coins)": a promise nobody can feel.
- Settings: 1,224 px; five sound controls for two things, an eight subject manual, statistics, two replays, erase as a red button on the main page.

## Crystals, page
```
header 56    Crystals                     "23 of 54"        [x]
WANTED 56    one strip: today's wanted crystal, picture 44, "Find it today: 2 keys"; gone when found
SHELVES      one row per place, 104 high: name 13 px, six crystals of 52 px on lit glass, one brass lamp per row
             found: full colour, one slow glint in the row; missing: its dark shape; four in view at 390x745
FOLD         "7 more places to discover", one line; no empty shelves past the next place
```
- Order: current place first, then by most found. Rows have one fixed height; pictures only near the window; the page's height is known at once.
- **Radiant row:** when a place is complete, a seventh small prism lamp at the row's end lights up piece by piece: "Radiant 2 of 6, all six: 3 keys".
- A full row: the lamp glows gold, a small brass plate "Complete, +10% there".
- **Tap a crystal:** a card of 320 px: the crystal at 180 px turning with the finger (tilt two layers, no film), name 20 px, rarity, one sentence of its story (`shelfStories.ts`, keep it), "Found 14 times, heaviest 320 g", frame bronze, silver or gold with "6 more to silver". Missing: its shape, "Basalt Cliffs, Epic, about 1 in 40". Odds only here.
- Frames replace crystal stars; the bonus stays the same and stands once: "+0.1% coins a frame".
- First opening of a new find: it is set down on the shelf by the smith's tongs, 700 ms, once.
- Sound `pageTurn` when a row is opened, `radiantChime` on a glint tap.
- Re-render the three cut crystals and change Epic plinths to walnut with an amethyst stud (`art/crystals.py`; light work: at most twelve pictures of 256 px).

## Settings, no scrolling at 390x745 and 320x568
```
Music      slider     icon tap = off
Effects    slider     icon tap = off
Vibration  switch     (only where the phone can)
How to play     >     six cards with a picture and one line each, 300 px
Your record     >     rocks, best streak, heaviest crystal, places, hours: ten lines
Your save       >     copy as text, load from text, see the film again, start over
```
Rows of 56 px on walnut. Slider: a brass knob of 32 px (touch 44) on a groove, a knock at each tenth. "Start over" only inside Your save, last, in two steps: "This erases 14 hours of play", then hold the button for 1.5 s. No red button on the main page.
Everything that saving, loading and prestige do today must still work: read the old sheet before you cut. Prestige lives in the Journey's card of place 6; leave a line "Star Shards: 12" in Your record.

## Contracts
`page`, `button`, `stateLine` from `kit`; crystal metadata as today; `kit.ts`, `drawers.ts`, `styles.css` and `icons.ts` are yours in this batch: keep changes small.

## Look at, to judge
Saves with 0, 5, 23 and 54 crystals at all seven sizes. A walk down and up: height changes by 0. The late cabinet as a picture: would you show it to a friend?

## If time runs short
Leave out the tongs, then the tilt. Never leave out fixed rows and the shorter Settings.

## Files
- Yours: src/ui/sheetShelf.ts, src/ui/shelf.css, src/ui/shelfCase.ts, src/ui/shelfStories.ts, src/ui/sheetSettings.ts, src/ui/settings.css, art/crystals.py, src/assets/crystal/ (only the cut ones), tests/e2e/shelf.spec.ts (new)
- Yours in this batch, shared later: `src/ui/kit.ts, kit.css`, `src/ui/drawers.ts`, `src/styles.css`, `src/ui/icons.ts`. Small edits, keep what others wrote.
- Not yours in this batch: onboarding: types.ts, engine.ts, debugHook.ts, storage.ts, main.ts, hud.ts, chrome.css, objective.ts, geode.spec.ts; sound-rare: sound.ts, cues.ts; chest-gifts: celebrate.ts.
- Beside you work: onboarding, sound-rare, chest-gifts, buddies-c, titan-5. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-crystals-settings --emptyOutDir
E2E_PORT=4367 npx playwright test <your specs>
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
