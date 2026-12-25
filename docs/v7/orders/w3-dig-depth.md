# Work order W3 `dig-depth`: a Deep Dig worth looking at, with real choices (Blender)

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`; all of `# audit:dig` in `/tmp/claude-0/s/834942362517/scratchpad/v7/findings.md`; the wave 2 order
`/tmp/claude-0/s/834942362517/scratchpad/v7/orders/w2-dig-reach.md` and its report (checkpoints, swings, gear prices, boss phases, recap
and pay are done there: do not redo them); every file in `src/dig/`; the pictures in
`/tmp/claude-0/s/834942362517/scratchpad/v7/director/menus2.png` (bottom row: camp, a floor, gear, relics).
Needs merged first: wave 2 `dig-reach`. Nothing in wave 3.

## Goal
The Dig is the game's second mode and looks like its poorest: flat brown squares on a brown page,
small flat icons, a camp that is one picture over a list. And a floor asks one question only: which
block next. Make it a place, and give each run three decisions that matter.

## Files you own
Everything in `src/dig/`; a new `art/dig_tiles.py` and `src/assets/dig/*`; `tests/dig*.test.ts`.
Seams: none outside the Dig except `engine.ts` where the Dig is created (if a new dependency is
needed). The save shape of the Dig may gain fields with defaults; nothing existing changes meaning.

## What to build, in this order
1. **Rendered blocks (Blender).** Replace the flat squares with modelled tiles, 160 px, at most 14
   KB each: dirt, stone, hard rock, each with two crack states; coin pocket, ore, gem cluster, gas
   vent, flask, crate, stairs, and the dug-out floor. Lit from the upper left like the rest of the
   game, with a dark bevel so the grid reads as a wall of rock, not a table of icons. The game falls
   back to today's drawing when a file is missing.
2. **Five depths that look different.** Floors 1 to 5 Old Workings (timber, warm earth), 6 to 10
   Crystal Vein (teal rock, clear points), 11 to 15 Flooded Gallery (wet blue stone, drips), 16 to 20
   Magma Seam (black rock, orange seams), 21 and deeper Star Chamber (dark stone with gold flecks).
   Each is a tint set and two tile variants over the same models plus a 780 x 420 backdrop behind
   the board, not a new set of everything. The floor header names the depth.
3. **Lantern light.** Unlit rock is dim and cool, a warm pool of light lies round the last dug cell
   and the Lamp gear widens it. One pre-baked light sprite, moved by transform; no per-frame
   gradient.
4. **Decision one, before the run: pack two of five tools** at the camp (each one use per run):
   Dynamite (clears a 3 x 3), Flare (shows the whole floor for this floor), Rope (leave now and keep
   the full haul), Pick oil (the next 5 swings hit twice), Canary (shows gas and the stairs). Tools
   are unlocked by floors reached, never bought with gems.
5. **Decision two, between floors: two doors.** After the stairs the player picks one of two doors,
   each showing in an icon and four words what lies behind: Rich vein (more ore, fewer swings back),
   Quiet floor (few hazards, small haul), Relic chamber (one chest, hard rock), Gas pocket (big gems,
   much gas). Drawn from the run's seed, so a reload shows the same two.
6. **Decision three, at each fifth floor: bank or press on** made clear. Before a boss, a card shows
   the haul now, what is kept if the run ends below (with the Satchel's share), and the boss's prize.
   Two buttons: "Bank and leave" and "Fight". No timer.
7. **A camp that is a place.** The camp picture becomes a scene with the cart, the lanterns that are
   lit one by one, the next boss as a shadow in the tunnel mouth, and the tools on a rack to tap.
   Gear, Depths and Relics keep their tabs under it; all text 11 px or more; scroll resets on tab
   change.
8. If time remains: relic sets (three sets of three; a full set gives one small named effect shown
   on the Relics tab).
Pay: tools and doors must not raise the Dig's coins per minute for the pacing player by more than
10%; say the measured number.

## How to check
`npx tsc --noEmit`; `npx vitest run` (doors and tools fixed by seed; each tool once; bank keeps what
the card says; saves from before load with no tools packed and play as today). Build to
`/tmp/claude-0/s/834942362517/scratchpad/v7/build-dig`; pictures at the seven sizes of the camp, a floor of each of the five depths, the
door choice, the bank card; a before and after pair of floor 1. No canvas created per swing; the
board holds 60 fps while blocks break (give the frame times).

## Report
Files and sizes; pictures; measured pay; frame times; what is left.
