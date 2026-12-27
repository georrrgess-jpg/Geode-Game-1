# vault-ten: Ten at once, copies, Celestial, and skins that strike like their rarity

Batch B5. Light on the machine. Builds on: vault-front, skins-menu, scenes-forge, scene-primordial. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 6 and 8 for this job, then this.

**Goal.** Make a ten build up instead of trickling, give copies a reason to smile, finish the Celestial scene, and let a worn skin show its rarity at every blow.

**What the player feels:** ten rocks roll in and one of them is glowing. And the hammer I wear feels rare all day.

## Measured today
- A ten: the table at 6.1 s, an **empty brick wall at 6.4 s**, then each Common 0.3 s with the same flip, two Epics told only by a rim, the Celestial at 12.4, skin at 17.0; cards 75 px tall, the lower third of the screen empty.
- A copy plays the same 9 s, then "Copy 2, +200 dust"; nowhere does it say what dust is for.
- In play a Celestial strikes like a Rubber Duck: blue star, ring, dust ring, white bloom and the PERFECT word cover the contact in all five filmed skins (`renderer.ts` adds the skin's impact to the ordinary one). At rest it is 45 px wide.

## Ten (`ten.ts`), about 7 s for ten Commons
- One door, ten small geodes roll down the track one after another (90 ms apart) into a felt tray, 2-3-3-2, filling 60 % of the height; places are 82x112. Each stops with its seam in its true colour: the player reads the tray before anything opens. No order by rarity, no reel.
- Commons crack together in one ripple, 0.8 s. Rares 0.25 s each, a splash. An Epic pulls the camera to 1.15 for 0.7 s, crystals crown it. Legendary and better leave the tray and play their scene, at 60 % length if there are two of a kind, Primordial always whole and last.
- Tap anywhere: the next step at once. Skip: the finished tray.
- End: the tray in order of rarity, new ones in front with a gold dot, copies with their number; one line "7 new, 1 star, +35 dust"; a tap on a card shows its stage. Buttons Done, Open 10 again (only with 10 keys).

## Copy (`copy.ts`), 1.6 s, 2.5 for Legendary and better
The new hammer melts into the old one on the plinth: slides in from above, both glow, one ring; the star bar fills a notch ("Copy 3 of 5 to star 2"). Dust runs out of it into the meter of the pinned goal: "Aurora Crown, 3,200 of 6,000"; nothing pinned: the dust count. A new star: the frame gains a notch with a bell. First seconds as in the rarity's scene (`short: true`), so rarity is still felt.

## Celestial, "Observatory", 7.0 s
Keep the ring gyroscope of `cosmos.ts`, the best thing in the old opening; it gets a start and an end.
0.0 the ceiling opens like a dome, two halves slide in 0.8 s, the bricks sink out of view: camera climbs 300 px through two layers of cloud. 1.2 night sky in three depths, blue-white, no pink. 1.8 rings close in one after another, a bell each. 3.0 stars leave the sky and draw the skin's own `constellation`, line by line, 1.6 s. 4.8 all stops for 400 ms. 5.2 the lines fill with light and the skin is there; one wave of aurora passes outward in 1.2 s instead of a white flash. 7.0 the name in starlight.
Sound: glass harmonica and choir, no coins, no stab. At most 6 pictures (sky 1024, two clouds, ring set, star sheet, aurora ribbon); reuse what `vault/` has, make missing ones with a small script in 10 minutes or draw them once at build.

## In play: the ladder
When a skin is worn the common star and ring fall to 25 %, from Legendary up to 0; the skin's own burst takes their place at 1.3 times the size, on top for its first 180 ms, before the word. At rest skins are 25 % larger than today, whole inside x 384.
| Rarity | Adds |
|---|---|
| Common | a puff of its material, no trail |
| Rare | short trail; its own droplets, spores or gears at a Perfect |
| Epic | full trail; six small crystals grow at the contact and shatter after 400 ms |
| Legendary | element trail; a gold ring; embers lie on the bench for 2 s; idle life |
| Celestial | aurora ribbon; its constellation for 0.5 s at a Perfect; soft starlight on the bench |
| Primordial | light runs through the rock's cracks before it opens; the next of eight hues at each blow; all of them at the eighth Perfect in a row; black and gold rim at the hammer's place |
All of it stays behind words, needle and meter and within the paint budget of a break (6). Rehearse the worn skin's pictures when it is put on.
`renderer.ts` is yours this batch for the impact order and for two calls: `setSkinTint(colour of the find)` and `setSkinTitans(count at stage 3)` (both from `registry`).

## Look at, to judge
Six skins, one a rarity, same Perfect: six frames at +120 ms side by side in grey: a ladder? A ten with an Epic, a Legendary and a Primordial on film: no empty frame, no two cards alike.

## If time runs short
Ladder, ten, copy, then Celestial's dome (keep the old start).

## Files
- Yours: src/vault/scenes/celestial.ts, src/vault/scenes/ten.ts, src/vault/scenes/copy.ts (new), src/vault/uiOpening.ts, src/vault/opening.css, src/vault/cosmos.ts, src/vault/skinArt.ts, src/vault/skinFx.ts, src/render/hammerElement.ts, src/render/hammerSwing.ts
- Yours in this batch, shared later: `src/render/renderer.ts`. Small edits, keep what others wrote.
- Not yours in this batch: journey: types.ts, engine.ts, rewards.ts, main.ts, hud.ts, chrome.css, drawers.ts, objective.ts, kit, styles.css, icons.ts, geode.spec.ts; upgrades: balance.ts, celebrate.ts.
- Beside you work: journey, upgrades, titan-1, titan-2, journey-lands. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-vault-ten --emptyOutDir
E2E_PORT=4362 npx playwright test <your specs>
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
