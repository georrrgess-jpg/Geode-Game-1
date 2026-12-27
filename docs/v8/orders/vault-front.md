# vault-front: The roll, the scene stage, Common and Rare

Batch B2. Light on the machine. Builds on: registry, rules, kit. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 6 and 8 for this job, then this.

**Goal.** Replace the door and the reel by a two second roll that never lies, give each rarity its own scene module, and write the first two.

**What the player feels:** the key turns, something rolls towards them, its light climbs, and climbs, and stops.

## Measured today, seconds from tap
| | Reel starts | Card | Skin seen |
|---|---|---|---|
| Common | 3.0 | 5.5 | 6.2 |
| Rare | 3.5 | 6.0 | 6.7 |
| Epic | 4.2 | 6.7 | 7.8 |
| Legendary | 5.0 | 7.5 | 9.0 |
| Celestial | 6.2 | 8.7 | 12.8 |

- 80 % of the wait is the same door and the same reel. The part unique to a Common, Rare, Epic or Legendary lasts 0.7, 0.7, 1.1, 1.5 s: "the orange one". The reel shows only skins that were **not** won: near misses, which the rules forbid.
- The best finds bleach out: flashes of 0.7 to 1.0 white; the Legendary glow pulses 4 times a second.
- 28 card bitmaps are baked at once before the reel: 73 ms, 11 MB; with 68 skins 180 ms. Showers are emitted by chance per frame, so a 120 Hz phone gets twice as many.

## The roll (`scenes/roll.ts`), 2.0 s at most
0.00 key goes in, 0.25 turns with a clunk and a buzz of 12 ms, 0.45 the round door opens a hand wide, warm light on the floor.
0.55 a rough grey geode, 150 px, rolls out along a brass track towards the player: scale 0.5 to 1.25, it turns by its own circumference, small bounces at the rails, sparks at the joints, camera follows by 20 px.
From 0.75 its seam lights in the Common colour and climbs **one rarity a step** with a note a step, and **stops at the truth**. No fake stop, no step back, no other skins. Totals: 1.0, 1.15, 1.3, 1.5, 1.7, 2.0 s.
On the last step it stops dead in front of the player, 90 ms still, and the scene of that rarity takes over from exactly this picture (geode centre (195, 330), 200 px).
Art: use `vault/door` parts of today; the geode in 12 frames of 192 px from `geode/` art or a quick render `vault/roll_geode.webp` (4x3 sheet, at most 90 KB), seam as a separate white picture tinted by code.

## The scene stage (`scenes/stage.ts`)
Builds the registry's `SceneStage`; keeps clock, skip, hurry, words and buttons for all scenes. Builds the scene during the key turn: at most 6 large pictures decoded, no canvas afterwards. Emits by time, not by frame.
- Hold anywhere: 4 times as fast while held. Skip button 44 px: after 1.5 s the first time a rarity is seen, at once later; it lands on the finished stage.
- End of every scene: skin at 210 px on its plinth, name 26 px under it, rarity word, one line ("New" or "Copy 3, +80 dust"), buttons Use (green) and Open again or Done. Rarity letters start 60 ms apart **below** the plinth from scale 1.3.
- The result is saved by the engine before anything moves; `unseen` recovery stays as it is.
- Export `replayOpening(skinId)`: the scene of a skin already owned, without roll, keys or save. `skins-menu` calls it for "See it again".

## Common, "Crate", 0.9 s after the roll
The geode's shell falls away as planks: it was a crate of straw. 0.35 the lid pops (1 to 1.08), ten wood chips and straw. 0.5 the skin hops onto the bench, one 4 px bounce. 0.9 name. Camera still, lamp light, no rays. Wood knock, two notes of a harp.
## Rare, "Tide pool", 1.6 s
0.0 a drop falls on the shell, it turns to river glass. 0.2 a ring of water spreads on the bench and mirrors the picture above (one flipped copy at 30 %). 0.5 the glass ball rises, the skin's shadow turns inside. 1.1 it opens into 24 drops that hang 120 ms, then fall. Camera rises 12 px. Blue ripples slide over the wall: one texture in two layers. Glass tone, run of four, a drop.

## The others until their orders come
Move today's reveal into `epic.ts` and `legendary.ts` with the white capped at 0.35, and `cosmos.ts` into `celestial.ts`, so that nothing is lost. `scenes-forge`, `scene-primordial` and `vault-ten` replace them. A ten keeps its table, but deal the cards at once: today an empty brick wall shows for 0.3 s at 6.1 s.

## The Vault dish and the page
Move the button code to the dish that `stage` placed: 48 px, key count, a warm glow at 5 keys, once. In `ui.ts` (yours this batch as well) only swap the odds texts to `view().odds`, six rarities, "Epic or better within 6 opens", and keep "Open 10" hidden until 10 keys are owned: beside 9 keys it looks like a staged near miss.

## Look at, to judge
Film strips of all five rarities on a fake clock, every 100 ms, laid side by side: from the step after the roll no two rows may look alike. Colour off: Common and Rare still differ. Print the time from tap to skin.

## If time runs short
Leave out the mirror in Rare. Never leave out: no reel, the honest climb, hold to hurry.

## Files
- Yours: src/vault/ui.ts (odds and Open 10 only), src/vault/uiOpening.ts, src/vault/opening.css (new, cut out of vault.css), src/vault/vault.css, src/vault/fx.ts, src/vault/cosmos.ts, src/vault/uiEntry.ts, src/vault/scenes/{stage,roll,common,rare,epic,legendary,celestial}.ts, tests/e2e/vault.spec.ts (new)
- Yours in this batch, shared later: `src/render/renderer.ts`, `src/ui/hud.ts`, `src/ui/chrome.css`. Small edits, keep what others wrote.
- Not yours in this batch: titan-screen: types.ts, engine.ts, debugHook.ts, storage.ts, cloud.ts, main.ts, objective.ts; hammer-shop: kit, drawers.ts, styles.css, icons.ts, celebrate.ts, geode.spec.ts.
- Beside you work: hammer-shop, titan-screen, hammers-b, skins-1, buddies-a. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-vault-front --emptyOutDir
E2E_PORT=4344 npx playwright test <your specs>
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
