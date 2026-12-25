# Work order W3 `look-stage`: the bench, the stand, the meter and the light, to the standard of the best art in the game (one small Blender job)

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`; in `/tmp/claude-0/s/834942362517/scratchpad/v7/findings.md`, `# audit:art`: "Wall, window, bench and buddy all
sit at the same middle brightness", "Every rock hovers on a pointed underside above a flat disc",
"The rocks do not belong to the scene"; `docs/DESIGN_V7.md` 5.2 and 5.11. Then
`src/render/bgBench.ts`, `bgLamp.ts`, `bgFrame.ts`, `bgScene.ts`, `geodeRenderer.ts`,
`fxAtmosphere.ts`, and wherever the meter is drawn.
FIRST take fresh pictures of the build you are given (idle at places 1, 2, 5 and 8, a Rare and a
Mythic rock, mid-swing, at 390 x 745 and 320 x 568) and compare them with the list below; add what
you see, drop what earlier waves already fixed, and say so in the report.
Needs merged first: wave 1 `scenery`, `smooth`, `fixes-1`, `legible`; wave 2 feel contract and
`break-show`. Not yours: buddies (`w3-buddies`), the hammer (`w3-hammer-roles`), rule marks on the
meter (`w3-place-rules` draws them through `drawRuleMarks`; keep that call), scenery behind the bench.

## What is below a top mobile game today (from pictures of the current build, `/tmp/claude-0/s/834942362517/scratchpad/v7/director/stage.png`), in the order the player sees it
1. The rock floats. It hangs above the bench with a thin grey smudge under it; nothing holds it and
   it takes no light or colour from the room.
2. The meter is a plain capsule laid over the scenery with no housing; its red pin overlaps the
   bench edge and its ends are two loose diamonds. It is the thing the player watches most and it
   is the least crafted object on screen.
3. The lamp is a picture, not a light: no pool on the bench, no warm side on the rock, no change
   when a Rare or Mythic rock arrives.
4. The bench is a flat band with a hard line where it meets the scenery; nothing lies on it.
5. Between cracks nothing lives except the needle: no dust in the light, no glint travelling over
   the rock, no settling after a rock lands.
6. The three round side buttons (chest, Deep Dig, Vault) have three different rings and label
   plates, and the place plate is a fourth style.

## Files you own
`src/render/bgBench.ts`, `bgLamp.ts`, `bgFrame.ts`, `fxAtmosphere.ts`; the lighting, seat and shadow
parts of `geodeRenderer.ts`; the meter's drawing (its rules in `src/game/timingBar.ts` and
`pattern.ts` are not yours); a new `src/render/stageLight.ts`; a new `art/stage_props.py` and
`src/assets/stage/*`; the CSS of the side buttons and place plate in `chrome.css` (those blocks
only; the rest of that file belongs to `w3-look-menus`).

## What to build, in this order
1. **Seat the rock.** A cradle per era (six: Blender, 512 x 200, at most 30 KB each, front rim and
   back part as two pictures) whose front rim is drawn over the bottom 8 to 10% of the stone; a
   tight dark contact shadow under it and a wide soft one on the bench; the lower third of the rock
   tinted by the cradle and bench colour; a soft dark vignette on the scenery directly behind the
   rock so it stands out. The rock lands INTO the cradle with a 2 px settle and a puff.
2. **A meter worth watching.** A housing in the workshop's brass and enamel with end caps and a
   glass highlight, the track recessed, zones as lit enamel inlays (Good amber, Perfect green,
   Jackpot gold with a slow glint), the needle a jewelled pointer with a short motion trail, and a
   2 px drop of the housing when a hit lands. Baked once per layout and per zone change; per frame
   only the needle, the trail and one glint move. Same sizes and positions as today, so no rule or
   test changes. It sits ON the bench front, never over the scenery.
3. **Light that does something** (`stageLight.ts`). One warm pool from the lamp on the bench and
   the rock's upper left; a cool rim on the rock's right from the place; the pool takes the rarity
   colour for 0.6 s when a Rare or better rock lands and breathes slowly while it waits; during Gold
   Fever the room dims a step and the gold glows. All pre-baked sprites drawn with 'lighter' or
   'multiply' at low alpha, at most four a frame, none during the break itself.
4. **A bench with a story.** A bevelled front edge with a worn highlight, a soft shadow where it
   meets the scenery, and three small props per era placed outside the play area (a loupe, chisels,
   a cloth), baked into the scene.
5. **Idle life**, within the budget of six idle animations: dust motes in the lamp beam, one glint
   that crosses the rock every 5 s or so, crumbs that roll off after a landing, the lamp swaying a
   few degrees after a heavy hit. None with reduced motion except the glint as a slow fade.
6. **One family of side buttons**: one ring, one label plate, one badge for chest, Deep Dig, Vault
   and the place plate.

## How to check
`npx tsc --noEmit`, `npx vitest run`. Build to `/tmp/claude-0/s/834942362517/scratchpad/v7/build-stage`; before and after pairs of every
picture taken at the start, side by side, and the seven sizes idle. Counters: idle animations at
most 6, canvas creations and readbacks from impact to +1.6 s equal to 0, idle frame time not above
the build you started from (give both numbers). With `src/assets/stage/` removed the stage draws as
it does today.

## Report
Your starting list against mine; pairs of pictures; counters; files and sizes; what is left.
