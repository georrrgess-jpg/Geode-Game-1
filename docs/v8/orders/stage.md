# stage: A bench you can read at a glance

Batch B1. Light on the machine. Builds on: kit, smooth. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 4 for this job, then this.

**Goal.** Clear the workspace so that rock, needle and hammer lead at every level, and give the bench one voice for news.

**What the player feels:** "I can see my rock." At level 50 the bench is as clear as at level 1, only richer.

## Measured today
- About 22 things stand in 390x294 px at place 8 besides rock, stand and meter: three buddies, hammer and nine perk diamonds, tags with six pips, three labelled buttons with badges, streak badge, plate, wound marks, chandelier, floating stones, motes, cat, pay tag.
- Rock grey value 114 against 109 on its left at place 8; at place 6 the cracks match the orange room. Hammer head about 80 px wide, 2 px from the edge, purple on purple.
- Red badges on chest and vault are cut flat by the top bar (top 116 against bar bottom 117). Upgrade gains such as "Chip bonus +14%" run off the right edge.
- Upgrade cards at their cap already read "Full"; the sheet reads "Level 22, highest".
- The streak pill loses its right side: it is laid out 6 px from the edge but drawn inside the camera push. `break` moves the draw; you own the layout.

## The bench at 390x745 (stage y 118 to 412)
| Thing | Where and how |
|---|---|
| Rock | radius 96, centre (195, 266); nothing else inside x 80 to 310, y 145 to 375 |
| Chest, dig | 48 px dishes at x 6, y 124 and 180, shown only when there is something to do; label only for the first 3 uses |
| Nest | 56 px at x 6, y 236, left of the rock, never over the meter; knocks at 20, 40, 55; ready: glows and hops |
| Streak | pill 52x30 at x 332, y 126: number and flame; the prize shows 1.2 s at a step |
| Vault | 48 px dish at x 336, y 180, key count under it, no other badge |
| Place, trait | one 26 px ribbon 180 wide at the top centre; trait ribbon leaves 1.8 s after landing, then a 28 px icon on the stand |
| Lead buddy | 72 px tall, foot at (44, 398); his pips on his own base |
| Helpers | 40 px at 60 % brightness on the shelf behind the bench, x 96 and x 296; never in front of the rock |
| Hammer | rests at (338, 330), 120 px long, outline whole inside x 384; perk pips become a 5 step arc in the meter's right cap |
| Pay tag x1.5 | printed in the meter's end cap |
| Ambient | 8 slow motes at most, none in the rock's box; a critter every 40 s |
Eight things at rest. Scale by `computeStage` for the other sizes; on 844x390 the rock stands left, the board right; at 320x568 radius 76.

## Backdrops until the new ones come (`places`, later)
- One baked soft pool behind the rock per place, radius 190: light behind dark rocks (4, 6, 8), deep behind light ones (1, 5, 9). Grey difference at the outline 45 or more; today 5 to 45.
- Rest of the room: 30 % less saturation, 25 % less contrast, no detail below 6 px inside x 60 to 330, chandelier and crystals only in the outer 60 px and top 40.
- While the needle runs the room is 12 % darker; at an Epic or better it falls to 45 % (`stageLight.dim(level, ms)`, which `break` calls).

## The board below
- News strip: goal bar 44 px, under it the 20 px next-place strip: hammer icon walks to a 28 px picture of the place, "Basalt Cliffs 42%". Full: gold, "Travel", tap opens the Journey.
- Upgrade cards: gain text stays inside its card, clamp at 12 px. A card at its cap becomes calm: Buddy shows the lead's portrait and mastery bar, Fortune its star level, never one word across a third of the card.
- Dock: Journey, Hammers, Skills, Crystals, Goals; picture 34 px, name 11 px; pressed plank sinks 2 px; one gold dot at most. The level badge keeps its place and opens Journey, tab Levels. Until `journey` arrives (B5) the dock button and the strip open the map of today and the badge the road of today.
- **Take `dock.ts` apart for the others:** move the sell and re-cut offer (`createRecutPanel`) unchanged to `src/ui/recutPanel.ts` with its styles in `src/ui/recut.css`. `break-rare` rebuilds it in B3 while `buddy-home` has `dock.ts`.

## Stage voice
`voice.ts` stands: `voice.say({ kind, seconds, show, hide })` returns the way to take the line back. Toasts, goal toasts and tips use it. **Still to move:** the sell and re-cut offer (`offer`), Titan and place news (`news`), "High five!". Then drop `data-news` from the `voice.hold()` line in `hud.ts`. Canvas words stay with `break`; `voice.rockOpen()` keeps the others away meanwhile.
A rock that a tip explains gets no ribbon (`told` in `traitLabel.ts`): one message a rock. Measured: the Titan banner lay over JACKPOT, the "Meet your buddy" card over JACKPOT in 5 of 6 frames at 320x568. High five becomes a small tap on the buddy after the coins.

## Leftovers that belong here
- `hammerSwing.ts`: `SIZE.PRIMORDIAL` becomes 1.25, as in `skinArt.ts`. Take `SKIN_META_2` out and delete `src/vault/skinMeta2.ts`.
- `hammerDesigns.ts`: the new hammers' faces reach 43 wood, 51 iron, 55 brass, 55 gold, 48 plasma. Drop the steam loop in the brass `live()`: its chimney is gone.
- `hud.ts`: the 'chisel' purchase still celebrates a new or bigger buddy. The upgrade no longer brings anyone: remove that `celebrations.push` and its helpers.
- `hud.ts`: `'vault-keys'` carries `source`; hand it to `vaultEntry.paid(amount, source)` and say it in the line ("Key from the chest").
- `chrome.css`: "2x coins" (`.toast-boost small`) has a contrast of 2.4 at moments; give it a solid plate and 4.5.
- `bgPlace.ts` takes a released picture for a missing one and paints the drawn room. Let it ask again, so place pictures can be let go.
- Badges count from `waitingCounts(state)` in `src/game/waiting.ts`, nowhere else.

## Contracts
**In your first ten minutes** export `dim(level: number, ms: number): void` from `stageLight.ts`, even if it does nothing yet: `break` calls it.
You read `view.lead`, `view.helpers`, `view.egg`, `view.nextPlace`, `ask()` from `wire` (same batch). Code against the types in its order, with safe defaults when a field is missing. No buddy has new art before the next batch: draw lead and helpers with `drawBuddy`, form = place of the id in `OLD_FORMS` (`src/buddy/roster.ts`). The loops in `renderer.ts` and `bgChips.ts` belong to `break` and keep reading `buddyForm` and `buddyCount`, which `wire` fills from the lead and helpers. Export `stageRects()` (name to box) for the overlap test.

## Look at, to judge
The bench of places 1, 4, 5, 6, 8 and 9 on early, mid and late saves, in grey and blurred by 6 px: the rock must be the clearest shape every time. Then all seven sizes.

## If time runs short
Leave out the landscape polish and the nest's knocking. Never leave out the rock's box, the hammer inside the edge, the voice.

## Files
- Yours: src/ui/dock.ts, src/ui/recutPanel.ts, src/ui/recut.css (new, moved only), src/ui/voice.ts (use), src/render/buddyStage.ts, src/render/bg*.ts except bgChips.ts, src/render/stageLight.ts, src/render/meterArt.ts, src/render/hammerRenderer.ts, src/render/fxStreak.ts
- Yours: src/render/hammerSwing.ts, src/render/hammerDesigns.ts, src/vault/skinMeta2.ts (delete), src/tutorial/traitLabel.ts, src/tutorial/tutorial.css
- Yours: src/dig/uiEntry.ts, src/vault/uiEntry.ts, src/titan/uiEntry.ts (their stage buttons), tests/layout.test.ts, tests/bgAlive.test.ts, tests/bgPlace.test.ts
- Yours in this batch, shared later: `src/ui/hud.ts`, `src/ui/chrome.css`, `src/shared/layout.ts`, `src/styles.css`, `src/ui/kit.ts, kit.css`, `src/ui/icons.ts`, `tests/e2e/geode.spec.ts`. Small edits, keep what others wrote.
- Not yours in this batch: wire: types.ts, engine.ts, balance.ts, debugHook.ts, storage.ts, cloud.ts, rewards.ts, main.ts, objective.ts, celebrate.ts, drawers.ts, sound.ts; break: renderer.ts.
- Beside you work: wire, break, titan-fight, furnace-art, intro-title. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-stage --emptyOutDir
E2E_PORT=4337 npx playwright test <your specs>
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
