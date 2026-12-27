# skins-menu: My skins: find it, try it, use it

Batch B4. Light on the machine. Builds on: vault-front, skins-1, rules. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 4, 6 and 8 for this job, then this.

**Goal.** A skins page that stays clear with 68 skins: a big stage, filters, four across, use with one tap, and a try-out swing for every skin.

**What the player feels:** a jeweller's cabinet. My treasures come first, I touch one, it swings, it is mine to use.

## Measured today
- Cards 117x202, three across, 2,049 px for 28 skins in a window of 440; 68 skins would be 23 rows, about 4,900 px, 11 screens. No filter, no sort, no headings; owned ones drown between locked ones; the worn one is off screen.
- Using a skin takes five steps, and the worn look offers a brown "Take it off" as the main button.
- The list grew 26 px under the finger (`content-visibility` with one guessed height). The page is 4 to 47 px wider than the screen because `.vs-rays` turns inside a scroller.
- "Open 10" is cut by its own fill. "Craft: 8,000" is a grey button about a skin nobody can buy.

## Page: tabs "Open" and "My skins"; opens on My skins when no key is owned
```
MY SKINS, 390x745
y0    header 56    Vault                         [key 12] [x]
y56   TABS 44
y100  STAGE 210    velvet niche in walnut; the skin 170 px tall at the left, alive;
                   right: name 20 px, rarity plate, "Copy 3 of 5 to star 2", dust line if missing
                   three 44 px buttons under it: Try, Heart, See it again
y310  FILTER 44    Owned 8 | All 67 | Missing 59 | six rarity gems (tap = only that one)
y354  GRID 331     four across, card 86x112, gap 6, in sections
y685  ACTION 60    Use (green) / "In use" with a tick / "Craft, 400 dust" / "1,200 dust short"
```
320x568: stage 150, cards 70x92, still four across. Landscape: stage left, grid right.
- **Sections:** sticky heading 32 px "Legendary 2 of 14" with a thin bar and the rarity's gem. Order: Primordial first in All; in Owned: in use, hearts, then by rarity.
- **Cards** 86x112: still from the pack `skins-stills` (await `whenStills()`), the rarity's frame, stars as small notches, heart, gold dot when new. **No name on a card**; it stands on the stage. A missing one is its own shape in the dark with a rim of its rarity's colour: Primordial ones a black shape with one moving vein.
- **Frames** in steps: walnut; steel with rivets; carved with silver vine; cast gold whose crest breaks the top edge; glass with an orbit ring; obsidian that breaks all four edges and throws light on its neighbours. Told apart without colour by outline and by 0 to 5 gems. Draw with CSS and one picture each (`vault/frame-<rarity>` exists for five).
- **Fixed heights** by calculation: `aspect-ratio` cards, rows and headings of known size, only rows near the window hold pictures. The height is right from the first frame.
- Opening scrolls the used skin into view. The filter is remembered on the device.

## Tap, try, use
Tap selects and shows it (120 ms slide, never rebuild the grid). A second tap on the card, or Use, equips: the hammer jumps off its stand, strikes a pebble with its own burst (350 ms), a brass stamp "In use" lands; the bench hammer changes. First card of the grid: "Plain hammer".
**Try**, also for missing skins: the stage becomes a little bench, three blows on a pebble with trail, impact and the Perfect effect, 2.4 s, in a small canvas made when the page opens. This is what makes a player chase one.
**See it again** plays the opening scene of a skin owned (`replayOpening(id)` from `vault-front`). **Heart** marks favourites and puts them first.
**Craft:** the dust goal: pin one missing skin; its bar shows on every copy won: "Aurora Crown, 3,200 of 6,000".
Section "Feats" at the end: Titan Knuckle and pass skins, with what to do for them.

## Tab "Open"
The round door itself, alive (breathing seam, dust in the light), 300 px. Keys hang on a rack as real keys up to 10, then a number. "Open 1, 1 key" green; "Open 10" only from 10 keys, slate wood with keys on it. One line: "Epic or better within 6 opens". Below: the key meter "31 of 60 rocks to the next key".
Two quiet 44 px buttons: "Odds and guarantees" (table from `view().odds`, with "0.1% each open, about 1 in 400 with guarantees") and "How to get keys" (meter, Titans, some chests, streaks of 30, then More ways).

## Look at, to judge
With 1, 8, 30 and 67 skins, all seven sizes. A scripted walk down and up: height changes by 0. From the bench to another skin in use: 3 taps. Six frames in grey: six steps.

## If time runs short
Leave out See it again, then the brass stamp. Never leave out filters, fixed heights, Try and Use.

## Files
- Yours: src/vault/ui.ts, src/vault/uiArt.ts, src/vault/vault.css, src/vault/skinsPage.ts, src/vault/openPage.ts, src/vault/tryOut.ts (new), tests/e2e/skins.spec.ts (new)
- Not yours in this batch: goals: types.ts, engine.ts, rewards.ts, main.ts, hud.ts, chrome.css, drawers.ts, objective.ts, kit, styles.css, icons.ts, celebrate.ts, geode.spec.ts; rocks: renderer.ts; sound-core: sound.ts, cues.ts.
- Beside you work: goals, sound-core, scene-primordial, rocks, skins-2. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-skins-menu --emptyOutDir
E2E_PORT=4355 npx playwright test <your specs>
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
