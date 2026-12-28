# titan-fight: The duel: rules, decks and the rig that plays them

Batch B1. Light on the machine. Builds on: rules, registry. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 9 for this job, then this.

**Goal.** Write the new Titan fight as pure tested rules with eight personalities, and the small engine that moves a layered Titan.

**What the player feels later:** a creature that attacks, that can be read, and that they beat because they learned it. The old fight stays playable until `titan-screen` replaces it next batch; do not touch `fight.ts`, `ui*.ts` (one line apart, see Leftover).

## Measured today
All 24 fights are one fight: 20 to 27 s, always 15 Perfect or 22 Good taps; the Titan never attacks; no way to lose before the end; phases follow spots spent, not damage; the Perfect window falls to 51 ms at place 8. The body only scales by 0.4 %.

## What stands now (B0)
- `rankPrize()` in `data.ts` already pays the version 8 prizes; medals are `titan.medals`, 0 to 3. The code says rank, the player reads stage.
- `src/titan/bodyTypes.ts` and `bodyFor(tier)` (null while nobody has built the body) are ready. Slots (`eyes`, `mouth`, `handL`, `blow`) are entries of `parts`.
- `createTitans()` in `model.ts` begins the old fight. Add `beginDuel(tier, options)` beside `begin()`, with the same guards: only the latest duel pays, and an attempt counts once. `titan-screen` removes the old way.
- Save, additions only: `stars` (per place and stage: win, three flames, clean break) and `losses` (since the last win, for `slower`), with default and `sanitizeTitan`; old saves have none. Export `mergeTitan(a, b)` from `save.ts`: the higher of each, stars joined. `wire` puts it into `cloud.ts`, which merges only the vault today. Have the names there in your first ten minutes.
- **Leftover:** `src/titan/ui.ts` line 571 reads `skins/<worn>`. New skins only have `skins/stills_<worn>`: read that first. Nothing else in that file.

## Rules (`duel.ts`, `verbs.ts`), no DOM, seconds in, state out
- `createDuel({ tier, stage, attempt, from?: 0|1|2, slower?: boolean })` with `update(dt)`, `press(at)`, `release(at)`, `swipe(dir, at)`, `view()`. The same attempt number gives the same strings.
- Entrance 2.5 s, phase of two rounds (string, then opening), 2 s break after each phase, finisher. At 90 s openings double: the Titan tires. Nobody loses to a clock.
- **Verbs.** Parry: tap; wind-up 0.9, 0.78, 0.66 s by stage; Good +-150 ms, Perfect +-75, never under 60. Dodge: swipe of 32 px or arrow keys, 1.0 s. Hold: press, let go at the end of the beam, wind-up 0.8, beam 1.2 to 1.8. Strike: tap cores in an opening of 3 s, one every 0.35 s, 6 to 8 of them, targets 64 px, at least 0.3 body widths apart.
- One question at a time; no core within 350 ms of an attack. No wind-up under 0.6 s. A wrong verb is a hit taken. Too early says "Too soon" and gives one more chance if 200 ms are left. Tap times are corrected by the display delay, at most 80 ms, as today.
- **Lantern** 5 flames, 4 at stage 3; five Good parries in a row light one. **Armour** 3 x 100: parry 6, Perfect 10, strike 7, last strike of an opening 14; a row of five lights the hammer: +3 a strike until hit.
- An opening always comes; Perfect parries make it up to 1 s longer. A phase ends only when its armour is gone.
- Out of flames: `lost { reached }`; the next duel may start `from` that phase. A run that began at phase 1 is the only one that counts for a medal and stars.
- **Finisher:** a needle runs along an arc; hold, let go in the green (34 degrees), Perfect 12 degrees. A miss is one more pass.
- After two losses at a stage offer `slower`: +20 % wind-up, same prizes, said plainly.
- Stage 1 teaches the trick with strings of 3 or 4 blows; stage 2 adds a feint and 5 or 6; stage 3 borrows a verb and phase 3 is a set piece.

## Decks (`decks.ts`): five strings a phase, never the same twice running
| Titan | Trick | Phase 2 | Phase 3 at stage 3 |
|---|---|---|---|
| 1 River Warden | slow slaps, both hands parry; frog croaks on the beat | skips pebbles 1-2-3, parry returns them | Hold a wave, three skipping stones |
| 2 Basalt Colossus | pillars left or right: Dodge | two lanes, a standing pillar blocks one | shown first, then done: left, right, right, left |
| 3 Canyon Sphinx | three eyes blink an order: tap it back | sandstorm: outlines and sound only | four and one lie, marked with a wink |
| 4 Grotto Heart | every blow on a beat of 90 | dark, only heart and fists glow | 120, call and answer |
| 5 Glacier King | frost breath: Hold, let go as his cheeks fall | beard over the cores: Strike three times | Hold, swipe, Hold |
| 6 Rift Furnace | fist stops 0.3 s, then hits; the vent flares on the real one | parry throws the coal back in | five quick blows, then 5 s of steam |
| 7 Crowned Vault | feints: only blows with a lit gem are real | strike when the dial's notch is up | two feints, one real, dial between |
| 8 Fallen Star | throws chunks: parry returns them, up to 4 rallies, each 8 % faster | orbiting paws: strike them in front | long rally, dodge, catch |
A move is data: `{ verb, limb: 'L'|'R'|'both'|'mouth'|'body'|'prop', at, windup, pose, sign?: 'feint'|'delay', side?, prop? }` (`prop` names a cell of the body; missing cells fall back to a drawn stone). New behaviours beyond the four verbs (order, dial, rally) are small pure functions beside their deck.

## The rig (`rig.ts`, `poses.ts`)
Plays a `TitanBody` from `src/titan/bodies/`: 14 to 20 `drawImage` a frame, parent to child, numbers in preallocated arrays, nothing made per frame.
```ts
import type { DuelPose, TitanBody } from './bodyTypes';     // from `registry`, section 9 of the design; do not change it
rig.pose(p, ms, ease); rig.look(x, y); rig.mouth('shut'|'talk'|'roar'|'o'); rig.eyes('open'|'half'|'angry'|'hurt'|'dizzy'|'shut'); rig.plates(left: number);
rig.prop(name, x, y, turn, scale, alpha);  rig.draw(ctx, x, y, h, t);      // a prop is a cell of the sheet, drawn only when a deck or `live` asks
```
- Into a wind-up 0.6 to 0.9 s, ease in, 60 ms still before the hit; out of a blow 120 ms. The striking hand goes up 90 px, then swaps to the big blow hand and grows 0.5 to 1.25 in 130 ms with one smear frame.
- Alive: breath 2.4 s and 1.5 % of the body, shoulders 6 px, head 3 px a quarter beat later, blink every 2 to 5 s, pupils follow the last touch by 7 px, a habit every 6 s. Loose bits trail on a spring by 80 to 140 ms.
- `body === null`: a drawn boulder with circles for hands runs the same poses.

## Tests
A scripted player 120 ms late with 20 ms spread wins stage 1 of all eight in a median of 55 to 70 s and loses fewer than two flames; one who only taps never wins from Titan 2 on; one who does nothing loses in 25 to 45 s. All 24 duels end. Old medal saves unchanged.

## Look at, to judge
Print each deck as a line of text a drummer could play. If two Titans read alike, change one.

## If time runs short
Finish Titans 6, 1 and 2 first; give the others their trick only in phase 1 and plain strings later, and list what is missing.

## Files
- Yours: src/titan/duel.ts, src/titan/decks.ts, src/titan/verbs.ts, src/titan/rig.ts, src/titan/poses.ts (all new), src/titan/model.ts, src/titan/save.ts, src/titan/types.ts and data.ts (additions), src/titan/ui.ts (line 571), tests/titan.test.ts, tests/duel.test.ts (new)
- Not yours in this batch: wire: types.ts, engine.ts, balance.ts, debugHook.ts, storage.ts, cloud.ts, rewards.ts, main.ts, objective.ts, celebrate.ts, drawers.ts, sound.ts; stage: hud.ts, chrome.css, layout.ts, styles.css, kit, icons.ts, geode.spec.ts; break: renderer.ts.
- Beside you work: wire, stage, break, furnace-art, intro-title. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-titan-fight --emptyOutDir
E2E_PORT=4339 npx playwright test <your specs>
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
