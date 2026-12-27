# titan-screen: The duel on screen, the Rift Furnace from end to end

Batch B2. Light on the machine. Builds on: titan-fight, wire, kit, furnace-art. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 9 for this job, then this.

**Goal.** Replace the old boss screen with the new duel: signs, stage, lantern, finisher, cards and prizes, playable for all eight with the Furnace as the finished one.

**What the player feels:** it moves, it means me, I can read it, I beat it.

## Measured today
The Titan stands still while 15 to 18 spots are tapped; 0.9 s of glow then 0.71 s of ring for each. Hammer is a sticker that appears already landed and fades in 0.26 s. Word, damage, flare, chips and the next spot share the same 80 px. The lowest quarter of the screen is black with three counters nobody reads. A medal sits on the beaten Titan's face.

## The screen, 390x745
| Part | Where |
|---|---|
| Name 20 px, stage plate I II III, pause 44 px | y 12 to 56 |
| Lantern: five flames 28 px | y 60 to 92, centred |
| Armour: three brass bars 100 px wide, 12 px high, the live one bright | y 96 to 110 |
| Titan | 60 to 64 % of the height, head room 90 px, feet at 82 % |
| Word band, one word at a time | 72 % of the height |
| Thumb zone | the lowest 35 %: parry, hold and swipe never need a finger on the Titan |

## Signs (`uiSigns.ts`): shape first, colour second, the same on every Titan
- **Parry:** white ring 6 px wide with a dark rim closes on the striking limb from 2.2 to 1; flashes gold in the last 75 ms.
- **Dodge:** a red band `#FF4A3D` with white stripes on the half of the floor that is hit, chevrons to the safe side, 96 px high.
- **Hold:** a blue bar `#2F86F0` bends round the thumb, 120 px wide; it fills while the beam lasts; let go at the notch.
- **Strike:** gold crystal `#FFD23F` with a white edge, 64 px, pulses; in an opening the body is 12 % darker.
- First time a verb is met: slow it to half speed once, a hand and at most five words ("Tap when it closes"). Never again after a success.

## Weight
- Hammer swings in 90 ms from off screen with a tapered arc, contact, 160 ms rebound, 58 % of the body wide, in the worn skin.
- Hit stop: Good 40 ms, Perfect 80, armour breaks 140, finisher 220. Recoil 14 or 24 px away from the blow, that arm thrown back 25 degrees.
- Player hit: flame blown out with a wisp, 4 px shake, a red vignette at 30 % for 200 ms, no text.
- Flash at most 0.35. Damage numbers only on strikes. Shake 4, 8, 14 px. Break between phases 2 s: plates fall and bounce, the light changes, one line such as "Its shell is off".
- **Finisher 5 s:** all quiet, core open, camera 1.18. An arc 300 px wide under the heart with the bench's own needle. Hold: the hammer grows from 120 to 260 px and glows; let go in the green. Perfect: 0.5 s slow, twice the crystals, "Clean break", gold rim on the medal.
- Entrance as today, it is good: dark, three steps, lit eyes, name, roar. First time 2.5 s, later 0.6.

## Before and after
- **Fight card** (a page): the Titan's head 200 px, its trick in one sentence ("His fist stops, then hits. Watch the vent."), three stage plates, the prize of the chosen stage in pictures, the three stars, one green Fight.
- **Won:** Titan sits dizzy, the crystal in the open belly; prizes land one by one on the stone; medal beside him, never on his face; stars; buttons Next stage or Done.
- **Lost:** "Phase 2 reached", buttons "Go on from phase 2" and "Start again"; after two losses "Slower blows" as a quiet switch. No blame, one tip about the verb missed most.
- Prizes from `rankPrize`; the place egg of stage 3 through `engine`. **Stars** (win, three flames left, clean break): 10 gems each, once. Old medals show as won; their stars are still open.
- Titans without a body use the old picture on the rig as one part, with the drawn hands: all eight are playable today.

## Contracts
`createDuel`, `rig` and `DECKS` from `titan-fight`; `bodyFor(tier)`; sounds `duelWindup duelParry duelPerfect duelDodge duelHold duelStrike duelHurt duelArmour duelFinish duelLaugh`. A wind-up plays its two rising beats 0.5 and 0.25 s before the hit, so it can be played by ear. `titanPortrait(tier, px)` exported for the Journey.
Keyboard: Space taps and holds, arrows dodge. Leaving the app pauses; coming back counts 3, 2, 1.

## Look at, to judge
Film of the Furnace at three stages, frame every 300 ms, text hidden: a different pose in at least 7 of 9 frames. At 320x568 and 844x390 no sign touches the lantern. Three screens of paint at most, no canvas made after the entrance.

## If time runs short
Leave out stars, then the slow first lesson. Never leave out the lost card with "Go on".

## Files
- Yours: src/titan/ui.ts, src/titan/uiArena.ts, src/titan/uiFight.ts, src/titan/uiSigns.ts (new), src/titan/titan.css, src/titan/types.ts, src/titan/data.ts, src/titan/fight.ts (delete), tests/titan.test.ts, tests/e2e/titan.spec.ts (new)
- Yours in this batch, shared later: `src/shared/types.ts`, `src/game/engine.ts`, `src/game/debugHook.ts`, `src/save/storage.ts`, `src/save/cloud.ts`, `src/main.ts`, `src/ui/objective.ts`. Small edits, keep what others wrote.
- Not yours in this batch: vault-front: renderer.ts, hud.ts, chrome.css; hammer-shop: kit, drawers.ts, styles.css, icons.ts, celebrate.ts, geode.spec.ts.
- Beside you work: hammer-shop, vault-front, hammers-b, skins-1, buddies-a. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-titan-screen --emptyOutDir
E2E_PORT=4343 npx playwright test <your specs>
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
