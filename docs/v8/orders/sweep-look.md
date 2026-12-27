# sweep-look: Revision: hunt everything that looks cheap

Batch B10. Heavy render order. Builds on: icons-a, kit, stage. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 4 and 14 for this job, then this.

**Goal.** Look at every picture, effect and screen of the finished game with a stranger's eye, name the weakest thirty, and make each of them as good as the best.

**What the player feels:** no single thing in this game is bad any more. It feels like one pair of hands made it.

## Why
The player asked for a round that hunts anything of low quality or unprofessional. The orders before you each made their own corner good. Nobody has yet looked at all of it side by side. Take nothing for granted because it is new.

## Round 1: see everything (15 minutes)
1. Contact sheets, at the size shown in the game, on the background it is shown on, in colour and in grey: all icons at 24 and 40 px; all 68 skins at 86 px and on the bench; 14 hammers; 17 buddies; eight Titans in three poses; 54 crystals at shelf size; rocks (9 places by 5 finds); rooms; benches; islands; road prizes; chests, parcels, relics.
2. A tour of every screen at 390x745 with early and late saves next to the pictures of version 7 (`S/shots/base/`).
3. Film strips: five breaks, six vault scenes, a ten, one hatching of each rarity, one fight, a buy, a level up, travel, film and title.
4. Give each one a mark from 1 to 5 for four questions: does it read in half a second; do light and material match section 2; is anything cut, blurred, noisy, muddy or flat; would a paid game ship it? Write `S/sweep-look/list.txt`, worst first.

## Round 2: repair (35 minutes)
Take the list from the top. For each: say in one line **why** it is weak, choose the cheapest cure, do it, compare.
| Weakness | Cure, cheapest first |
|---|---|
| wrong light, too violet, too flat | render again from its script with the rig of today: no modelling |
| muddy at its size | fewer, larger shapes; 10 % more value difference; outline by section 2 |
| cut or off centre | margins and pivot from `sprite_bounds.py` |
| from another set | the mesh from `icons_lib.py` instead of its own |
| looks like plastic or an emoji | change the material: walnut, brass, leather, stone, gem |
| does not read as what it is | change the idea, once, in 10 minutes; else use a simpler one |
| a dull effect | longer stillness before, fewer pieces, its own shape; never more white |
Likely candidates: skins never made again (the 28 old ones beside the 40 new), old crystals beside new shelves, `rank/` badges, mole, weather and motes, the traits, prestige, the sign for no connection, empty states, the app's own icon and loading picture.

## Round 3: professional (10 minutes)
- Words on every screen against section 3 of the design: one word, one meaning; no em dashes, no capitals for shouting, no leftover version 7 words, no "undefined", no "0/0", singular and plural right.
- Same thing, same look: every close button, tab, price, count, tick and lock compared as cut-outs in one sheet.
- Six rarities in every place they appear: same colour, metal and order.
- Buttons without effect, sound without event, a card that opens empty: list and repair or hide.
Then look once more at the whole tour and mark again: no 1 and no 2 may be left on the list.

## Limits
Same names, frames and sizes, so that no code changes; budgets of section 13; the total of `src/assets` does not grow. No new features, no new screens. A CSS or TypeScript line outside your files goes to `S/sweep-fit/wishes.txt` or `S/sweep-smooth/wishes.txt`.

## If time runs short
What is seen every minute before what is seen once: bench, dock, icons, rocks, worn skins, goals; then vault, Titans, road; then the rest.

## Files
- Yours: art/ and src/assets/ apart from what `world-b` names below, src/vault/skins/, src/buddy/cast/, src/titan/bodies/, src/ui/icons.ts, src/data/ words only (names, blurbs; not catalog.ts)
- Not yours in this batch: sweep-fit: src/ui/ (without icons.ts), all css, the ui*.ts files, tests/e2e; sweep-smooth: src/render/, src/game/, src/save/, src/audio/, src/main.ts; world-b: art/places*.py, lagoon.py, map_islands.py, workshops.py, geodes.py, src/assets/place, map, workshop, geode.
- Beside you work: sweep-fit, sweep-smooth, world-b. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. To minute 15: round 1, sheets and the list. Do not repair anything yet.
2. To minute 50: round 2, one render in the background at all times while you judge the next.
3. To minute 60: round 3, marks again, report.

## Checks
```bash
GEAR_SCRATCH=S/sweep-look S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-sweep-look --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
