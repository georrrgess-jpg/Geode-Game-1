# Where version 8 stands

Read this first when picking the work up. The rules for working beside other chats are in `CLAUDE.md`, preferences and handoffs in
`docs/HANDOFF.md`, version 7 in `docs/V7_STATUS.md`.

## In short
- Version 8 was built on 27 and 28 December 2026 on `claude/focused-lamport-p8itqt` by one leading chat, a coordinating chat and about
  twenty helpers on branches `claude/v8-*`. All of them are merged there, and on 28 December the person had it merged into the
  shared branch.
- **On the game link since 28 December 2026, 14:44 UTC:** the build of commit `e704a07`, updated by account A, the only one that updates the link
  (see `CLAUDE.md`). All 436 files were compared with the build by checksum. Before the update `npm ci`, the type check, the build and
  `npx vitest run` (1204 of 1204) passed on that commit, and a real version 7 save opened in the build with nothing lost. The browser tests were
  not run again: the game itself is unchanged since `227e3d1`, where they passed. The link held the build of `0cee8e3` (version 7) before.
- Since 30 December 2026 the link holds version 10, see `docs/V10_STATUS.md`.
- **The last of version 8 on the link, 28 December 2026, 16:28 UTC:** the build of commit `5c7a771`. On iPhones the cards of "My skins" showed only their names:
  Safari lays out the inside of a button as a flex box even when it is `display: block`, so `align-items: center` (from `.vc`) squeezed the
  picture to nothing. Chromium does not, so give such a button `align-items: stretch`. Only `index.html` changed on the link. The type check, `npx vitest run`
  (1204 of 1204) and all 466 browser tests with `LAYOUT_FULL=1` passed on that commit, and the main screens were looked at in WebKitGTK
  (`apt-get install webkit2gtk-driver xvfb`), which shows such faults here. Not yet looked at on a real iPhone.
- One update of the link takes at most 256 paths, added and removed ones together, so it went up in two parts: first the page, sounds and main
  pictures in replace mode, then the other 214 pictures.
- A private test copy with separate progress exists on the account that built version 8. It is not the game link.
- Design: `docs/DESIGN_V8.md`. Work orders: `docs/v8/orders/`. What each builder left behind: `docs/v8/notes/`. Findings of the critics and what
  became of them: `docs/v8/notes/round1.md`, `round2.md`, `round3.md`. Every joining and its tests: `docs/v8/STATUS.md`.

## What is new
| Area | Version 8 |
|---|---|
| Money | three main currencies: coins for upgrades and places, gems for hammers, keys for skins. Dust stays inside the Vault, ore and lanterns inside the Deep Dig |
| Skins | 68 (40 of them new), a new rarest kind, Primordial; keys about three times rarer; an opening of its own for each rarity |
| Buddies | 17 with rarities, eggs to hatch, five masteries each, an own scene for each |
| Titans | eight new bodies, arenas, special hits, finishers, best times, 72 stars in the hall |
| Places and rocks | new rooms, new rocks, new pictures of all 54 crystals, the Journey page for places and levels |
| Deep Dig | new floors, four depths, new bosses, "bank it or go deeper" |
| Menus | one menu kit: Journey, Hammers, Skills, Crystals, Goals, Vault, Company, Settings |
| Sound | new instruments for tools, metals, rarities, buddies and Titans; the coded music stays |
| Start | new opening crack, title with the player's own rock, hammer and buddy, calmer first minutes |

## Rules that must hold
- Limits of one build (`vite.art.ts`): 480 files, 72 MB, page 6 MB. Pictures named `<group>/<owner>_<part>.webp` travel in packs.
- After new pictures: `python art/sprite_bounds.py`. After new skins: `node tools/v8/skin-bounds.cjs`.
- What one frame may paint, in screens of the phone (`tests/e2e/paint-budget.spec.ts`): the usual strike 3.5, golden and perk strikes 4.5, a Mega
  Geode 5, the single dearest frame of sixty strikes 6.5, shows of prizes 4 (a second Celestial 4.5). No canvas is made while something moves
  (`break-cost.spec.ts`). The first version of this page said 3 for every strike; that was a wish, these are the numbers the game is held to.
  Mend the picture, do not raise a number to pass.
- `tests/e2e/newcomer.spec.ts` plays the first ten minutes on an exact clock. It needs four to eight minutes on a busy machine.
- Nothing may overlap, be cut off or scroll the page behind it (`layout-gate`, `overlap` and `scroll` specs, seven sizes with `LAYOUT_FULL=1`).
- Pay, prices, odds and keys are held by `tests/pacing*.test.ts` on three seeds. Never move a window. Radiant gems of 25 and 5 were tried and
  taken back: the hammer rack filled 40 minutes too early.
- The save keeps its key and `version: 2`; `tests/` holds a set of saves from every version.
- Words in the game: "level" for the player, "place", "rocks", "mastery"; no "XP", no "rank"; no long dashes; text 11 px or more.

## Third round (28 December, 08:00 to 10:30 UTC)
Six critics played the joined game as six different people (a newcomer, a returning player, one near the end, an animation director, an art
director, and one who only held the game against the person's list). What they found, who mended it and what was decided is in
`docs/v8/notes/round3.md`; five of them looked a second time and confirmed that nearly all of it is gone.
In plain words: the saving for place 2 has a name and a bar, dear upgrades no longer invite before it, a Titan's news waits for the
player, a too early tap costs nothing in a re-cut, the Skills shine as cut gems, unowned skins can be found by their rarity's gem, the bench keeps
the rock in the middle when everything is lit, late Power levels show what they pay, gems can buy double coins (three times a day), the Glacier
King throws icicles, pages close in one motion.

## The last version and its tests
The game as built is commit `227e3d1`; what came after it on this branch are notes, status and tests only.
- `npx tsc --noEmit` clean; `npx vitest run` 1204 of 1204, with the pacing on its seeds; 436 files, 58 MB, page 3.7 MB.
- Browser, 390x745 (the tests about layout at their own smaller set of sizes): all 24 spec files, 399 of 399.
- Browser with `LAYOUT_FULL=1`, every size: 441 of 441, none repeated; the timing and smoothness tests
  24 of 24 on a quiet machine.
- The private test copy holds exactly this commit (every file compared by its checksum).

## Left open on purpose
- From the first critics' list (`docs/v8/notes/round1.md`, 50 of 55 done): V12, V7, V10, A16 and P12.
- `paint-budget.spec.ts`, "sixty strikes in a row", leaves the rarity of a find to chance and can fall by bad luck. What is known, and how to mend
  it, is at the end of `docs/v8/notes/smooth.md`.
- Place 9 has no Titan of its own.
- The keys come after about 20 minutes of a new game, as decided with the drop of the keys.
- With all 68 skins owned, dust from further openings has no use.
- Late Power levels still pay in three figures, so two neighbouring levels can show the same number; the card then names the next level that
  shows a gain. Why it was left: `docs/v8/notes/upgrades.md`.
- On a phone held sideways below 640 px the Power card has no room for that line.
- When the game lowers or raises its sharpness by itself, one frame still takes long (about 0.15 to 0.2 s on a computer slowed down four times;
  0.2 to 0.35 s before). See `docs/v8/notes/smooth.md`.

## Not checked by anybody
- The sounds by ear: only levels, lengths, spectrograms and voices at once were measured.
- Frame rate, vibration, heat and battery on a real iPhone. Costs were measured as painted screens and script time on a computer.
- The first hours played by a person who does not know the game. Critics and scripts played it; that is not the same.
