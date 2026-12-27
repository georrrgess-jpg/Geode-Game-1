# wire: Eggs, buddies, forging, chapters and the goal bar go live

Batch B1. Light on the machine. Builds on: rules, company, kit, registry. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 4, 5, 6 and 10 for this job, then this.

**Goal.** Plug the new rules into the running game: eggs that land and hatch, forging, chapters, new road prizes, one calm goal bar, and every sound name later orders need.

**What the player feels:** a geode egg lands on the bench and something in it is knocking; the bar on top always says where they are going.

## Measured today
- After minute 1 the goal bar said "Treasure Vault, you have N keys" for 706 of 841 seconds. Cause: `objective.ts` offers keys at 5 or more for ever and `waiting()` beats goals in `pick()`.
- Eight things call at once on a mid save. Four finished goals are claimed in 13 seconds at the start.
- Level 40 to 60 is 844 minutes, 55 % of the road, with no named prize after the last hammer at 40.
- Levels 4, 8, 13, 19, 25 promise a "New workshop room" that never appears: only the bench changes.

## Build
1. **Save.** Sections `buddies`, `forge`, `chapters`, `roadExtra` with default, sanitise and merge from the `company` modules. `version: 2` stays.
2. **Eggs in the engine.** Count the player's rocks; events `'egg-laid' { egg }`, `'egg-crack' { egg, share }` at 20, 40, 55 of 60, `'egg-ready'`, `'buddy-hatched' { id, repeat, mastery }`. The player taps the egg to hatch it (`engine.hatch()`); the result was fixed when it was laid. Pool = roster met with `castIds()`; the five old buddies count as present even before their new art lands.
   Road level 3 gives Pip's egg (fallback: rock 40 when level 3 is long past). When Pip hatches, Buddy level 0 becomes 1 and the Buddy upgrade card appears. A save with a Buddy level already keeps it.
3. **Lead and helpers.** `engine.bring(id, slot)`. The perk of the lead goes through `hammerPerks` style hooks; build each perk of the roster table. `buddyForm` and `buddyCount` stop deciding who stands on the bench. The Buddy upgrade stays the chip bonus.
4. **Until `buddy-home` arrives** hatching shows the plain reward frame: portrait, name, rarity, perk line, "Bring along". A hatch waits for an idle bench.
5. **Forging:** `engine.forge(hammerId)`; road hammers use `roadHammer()`. Event `'hammer-forged' { id, step }`; the view gains `forge`, and `HammerVisual` gains `forge?: 0|1|2|3` (filled in `hammerVisual`, `balance.ts`), so that `hammers-b` can draw the parts on the bench.
6. **Chapters:** `engine.chapter(place)`; event `'chapter-prize' { place, at: 3 | 5 }`; the hammer stand and trophy are flags the views read.
7. **Road prizes**, kept in `roadExtra` apart from `claimedLevels`, so players past them find them waiting:
   42 place egg, 44 the skin `terrarium`, 47 bench 7, 50 a forge step and a chest, 53 the skin `coralcrown`, 55 an egg that is Epic for sure, 57 bench 8, 60 the title's own entrance. A stop whose thing is not in the game yet (a skin, bench 7 or 8) pays a real prize now, 1,600 dust or 500 gems, and the thing itself is added free on the first load that has it, once (`roadExtra` remembers both). Past 60: every fifth level a chest, every tenth a fixed skin or 1,600 dust, next to the +1 %.
   Benches 7 and 8 come with `world-b`, the last batch. Reword: "New bench: Velvet and gold".
8. **The bar** (`objective.ts`): every system hands in candidates; `ask()` returns `{ bar, stage, dock }`, one each.
   Order for the bar: lesson, ready to travel, Titan awake (6 s once, then back), egg ready, goal, level. Waiting keys, chests, gifts never take the bar; a new arrival may borrow it 6 s once. The first ten goals run one at a time in teaching order: crack 3, buy Power, land a Perfect, x3 streak, three crystals, buy Fortune, crack a Rare, reach level 3, hatch Pip, open a chest.
   Stage badge: chest or lantern, the fuller one, only when full (3 chests, 5 lanterns) or after 10 quiet minutes. Dock: one gold dot where a tap gives something new; it goes after a visit. Vault shows its number and lights once at 5.
   `nextPlace(): { name, share, art } | null` for the strip under the bar.
9. **Sound names for the whole version.** Add to `UiSound` and map each in `sound.ts` `UI_CUE` to the nearest cue of today, so later orders never touch these files:
   `skinPrimordial vaultRoll vaultHush skinEquip dustPour eggLand eggCrack buddyHatch buddyCall buddyEquip duelWindup duelParry duelPerfect duelDodge duelHold duelStrike duelHurt duelArmour duelFinish duelLaugh hammerForged learn learnMaster roadStep roadStamp tabTick countUp padlock parcel pageTurn placeSeal`.
10. **Old saves meet the eggs.** Feats already done lay their egg on the first load on which that buddy has a module. Shelves full before version 8 lay at most three place eggs, one a day; the rest pay 40 gems each. `feats` and `paid` are joined on merge, so nothing is laid twice.
11. **Lines for the others in this batch**, put in during your first ten minutes: in `Renderer` `words?(): readonly { x: number; y: number; w: number; h: number }[]`, in `GeodeDebug` `words` that reads it (for `break`).
12. **Debug hook:** `layEgg(kind, id?)`, `hatch(id)`, `forge(id, step)`, `setChapter(place, n)`, `ask()`, `listBuddies()`.
13. **Reveal kinds** `hatch`, `forge`, `chapter` in `celebrate.ts`, plain, inside the reward frame.

## Contracts
```ts
interface Engine { hatch(): HatchResult | null; bring(id: BuddyId, slot: 0|1|2): boolean; forge(id: HammerId): boolean; chapter(place: number): ChapterView }
interface RenderView { lead: BuddyId | null; helpers: readonly BuddyId[]; egg: { share: number; rarity: BuddyRarity; line: number } | null; nextPlace: {...} | null; forge: Partial<Record<HammerId, 0|1|2|3>> }
// ChapterView comes from src/game/chapters.ts (company)
```
`stage` draws the nest and the strip from these fields; `break` never sees them.

## Look at, to judge
- A diary of the first 15 minutes by the scripted player: what the bar said and for how long. The same line that is not a goal never stays over 6 s; the next place is named before 75 s; no two arrivals within 90 s after minute 2.
- Pacing on three seeds with the best lead buddy and with none. Both inside the windows.
- Load the six test saves: buddies of the old forms are there, medals and levels unchanged.

## If time runs short
Leave out prizes past 60, then the last-hour perks (quill, gearwing). Never leave out the bar, the save sections and the sound names.

## Files
- Yours: src/game/buddies.ts, src/game/hammerPerks.ts, src/tutorial/staging.ts (conditions only), src/data/catalog.ts, src/dig/ui.ts (egg and perk seams), src/shared/theme.ts
- Yours: tests/engine.test.ts, tests/pacing.ts, tests/pacing.test.ts, tests/buddies.test.ts, tests/objective.test.ts (new)
- Yours in this batch, shared later: `src/shared/types.ts`, `src/game/engine.ts`, `src/game/balance.ts`, `src/game/debugHook.ts`, `src/save/storage.ts`, `src/save/cloud.ts`, `src/data/rewards.ts`, `src/main.ts`, `src/ui/objective.ts`, `src/ui/celebrate.ts`, `src/ui/drawers.ts`, `src/audio/sound.ts`. Small edits, keep what others wrote.
- Not yours in this batch: stage: hud.ts, chrome.css, layout.ts, styles.css, kit, icons.ts, geode.spec.ts; break: renderer.ts.
- Beside you work: stage, break, titan-fight, furnace-art, intro-title. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-wire --emptyOutDir
E2E_PORT=4336 npx playwright test <your specs>
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
