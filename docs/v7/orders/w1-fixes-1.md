# Work order W1 `fixes-1` (stage-clear): nothing hides the rock, the crown or the strike

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`. Then in `/tmp/claude-0/s/834942362517/scratchpad/v7/findings.md`:
in `# audit:art` the finding "The place plate hides the crown of Epic and Mythic rocks", and in
`# audit:vault` the findings "The skin and its impact burst are hidden behind the HUD on every swing",
"Top skins collide with the rock and the VAULT button at rest" and "Ten-key card backs are broken".
Also `# audit:feel` (line 764): "The hammer is off screen at the moment it hits the rock" and "Grade
and payout words are small, pale and jammed against the header"; and `# audit:layout` (line 888):
"Coin payout and hit words are covered by the header's hanging gem on every crack" and "The streak
badge sits on top of the hammer". These four describe the same fault from other angles and are in
scope; their numbers (head centre at contact about y=80 with the stage top at y=118; `HIT_ANGLE -1.29`
in `hammerSwing.ts:29`) are your starting point.
Pictures: `audit/coreloop/finecrop.png`, `common.png`, `tall.png`; `audit/art/k-mythic.png`, `k-fever.png`, `c_era.png`; `audit/vault/swingf.png`, `big.png`,
`zoom.png` under `/tmp/claude-0/s/834942362517/scratchpad/v7/`.

## Goal
On the player's own screen (390 x 745) the place plate covers the crystal crown of every Epic and
Mythic rock, and on every swing the hammer head and its impact burst disappear behind the plate, the
VAULT button and the grade word. The most important picture in the game is partly hidden all the
time. After your work the rock is whole, the strike is seen, and nothing overlaps at any of the seven
sizes.

## Files you own
- `src/shared/layout.ts`
- `src/render/hammerSwing.ts`, `src/render/fxHeadline.ts`
- In `src/ui/hud.ts`: only the place plate (the `tier-chip`) and the code that shows or hides it.
- The CSS rules of the place plate, wherever they live (`src/styles.css` or `src/ui/chrome.css`):
  only those rules. Another builder is editing the animations in `chrome.css`; keep your edits to the
  plate's selectors.
- `src/vault/vault.css`: only `.vo-back` and `.vo-back-key`.
- Tests: you may add `tests/layout.test.ts`.
Not yours: `renderer.ts`, the `bg*.ts` files (a scenery builder is replacing the room behind the
bench; it reads everything from `computeStage`, so keep the meaning of every `Stage` field), the vault
TypeScript, `skinArt.ts`.

## What to build
1. **A slim place plate.** A ribbon about 26 px high: place name and five small stars, no rock
   thumbnail (the rock is right below it). It still opens the Map on tap, with a tap target of 44 px
   (invisible padding). Text 11 px or more, no truncation of the longest name ("Sandstone Canyon",
   and later "Glowcap Hollow", "Prism Sanctum") at 320 px wide.
2. **The crown always clears the plate.** In the tight branch of `computeStage` (lines 96-104) the
   rock uses `TIGHT_CROWN 0.84` while crowned art reaches `CROWN 1.27`. Reserve the real crown: let
   the rock shrink (about 10% at 390 x 745) rather than slide under the band. The plate also sits
   about 2 px below the band the layout reserves (measured bottom 167, stage top 123): make the
   layout constant and the CSS agree from one number.
3. **The plate gets out of the way of a great rock.** While a Rare or better rock is waiting and
   during any swing and split, fade the plate to 0 (opacity only, 80 ms out, 350 ms back after the
   split). It must not take taps while hidden.
4. **The strike is visible.** Move the impact point from `(gx + 0.08r, gy - 0.84r)` (`layout.ts:99`)
   to the upper right shoulder of the rock, about `(gx + 0.42r, gy - 0.52r)`, and lower the wind-up
   arc in `hammerSwing.ts` so the head stays below the plate band and left of the VAULT button for the
   whole swing. Rest pose: lower the pivot by about `0.15r` and tilt the head outward so the big
   skins (Phoenix, Aurora, Starheart, Koi Lantern) touch neither the rock nor the VAULT button.
   The swing must still feel fast and heavy: the same timing, the same anticipation and follow-through.
5. **The grade and payout words are big, bright and clear of everything.** In `fxHeadline.ts` delay
   PERFECT, JACKPOT and the rest by about 120 ms, place them in the news band clear of the impact
   point and of the header's hanging gem, and give them the weight the layout review asks for (dark
   outline, full colour, never pale). The streak badge (in `hud.ts`, you may move it) must not sit on
   the hammer at rest or in the swing.
6. **Ten-key card backs** (`vault.css:501-511`): `.vo-back` gets `grid-template-rows: 100%` and
   `overflow: hidden`; `.vo-back-key` gets `height: 52px; max-height: 74%; width: auto;
   object-fit: contain`. Check the key sits centred inside every card.

## How it must look
- At 390 x 745 with a MYTHIC rock waiting: the whole crown is visible with at least 4 px of air.
- At contact, at least 80% of the hammer head is visible for every one of the 15 skins and for the
  plain hammer, and the centre of the impact burst is not under any HUD element.
- No overlap, clipping or truncation at 320x568, 375x667, 390x745, 390x844, 430x932, 844x390,
  1280x800 with the plate shown, with a Mythic waiting, mid-swing and mid-split.

## How to check
- `tests/layout.test.ts`: for each of the seven sizes (use the insets the HUD reports at that size;
  measure them once in the browser and put them in the test), the crown box
  `geode.y - CROWN * geode.r` clears the plate band, the impact point is inside the stage and outside
  the plate and side-button rectangles, and the meter, rock and buddies do not intersect.
- `npx tsc --noEmit`, `npx vitest run`.
- Build to `/tmp/claude-0/s/834942362517/scratchpad/v7/build-fixes1`, serve, and take: a waiting MYTHIC, a
  waiting COMMON, and ten frames of a swing (as `audit/vault/stage.cjs` and `swingf.png` did) for the
  plain hammer and for `phoenix`, `toadstool`, `aurora`, `starheart`, at 390 x 745; then the waiting
  MYTHIC at the other six sizes. Open ten keys once (the debug hook can grant them) and picture the
  card backs. Look at every picture yourself.

## Report
Files changed; the new numbers (plate height, crown margin, impact point, pivot); picture paths;
which skins still touch something and where; anything in files you do not own that needs a change.
