# company: Buddies, eggs, forging and chapters as pure rules

Batch B0. Light on the machine. Needs nothing before it. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 5, 6 and 10 for this job, then this.

**Goal.** Write the rules of buddies, eggs, mastery, forging and place chapters as tested pure modules that the next batch only has to plug in.

**What the player feels later:** "one more egg", a friend that grows with every rock, and a use for a full purse of gems. You build only the rules: no DOM, no canvas, no engine edits.

## Why
Two of the three upgrades are finished at hour 4, gems have no use after hour 8 (31,891 unused at hour 29), and hours 5 to 9 bring no new thing. Eggs, forging and chapters fill that stretch.

## Roster (`roster.ts`)
```ts
export type BuddyRarity = 'COMMON'|'RARE'|'EPIC'|'LEGENDARY'|'CELESTIAL';
export interface BuddyDef { id: BuddyId; name: string; rarity: BuddyRarity; blurb: string; feat?: FeatId; perk: { kind: PerkKind; full: number; line: string }; trick: string }
```
| id | Name | Rarity | Perk at full mastery |
|---|---|---|---|
| pip | Pip the Cogling | Common | +1 % coins |
| sprocket | Sprocket | Common | +2 % XP |
| mossy | Mossy (a snail with a geode shell) | Common | every 12th rock one more chip |
| button | Button (a mouse tailor) | Common | chips pay 2 % more |
| flint | Flint (a hedgehog of arrowheads) | Common | the Fever meter fills 1 % faster |
| golem | Brass Golem | Rare | chests need 1 rock fewer |
| lamplighter | Lamplighter (a firefly) | Rare | Gold Fever lasts 0.3 s longer |
| barnaby | Barnaby (a tortoise with a workbench) | Rare | a broken streak keeps 2, once every 30 rocks |
| quill | Quill (a magpie) | Rare | one gem every 180 rocks |
| sprite | Crystal Sprite | Epic | Golden rocks 10 % more often |
| automaton | Star Automaton | Epic | one missed re-cut in ten gets a second try |
| gearwing | Gearwing (a clockwork owl) | Epic | boosts last 10 % longer |
| frostkit | Frostkit (an ice otter) | Epic | one more swing in the dig |
| emberpup | Emberpup (a furnace puppy) | Legendary | turns one Good into a Perfect every 40 rocks |
| delver | Delver (the dig mole) | Legendary | the dig starts with the lamp one level up |
| prismfox | Prism Fox | Legendary | Radiant odds up by a tenth |
| atlas | Atlas, the little mountain | Celestial | wears the perk of any mastered buddy |

Feats: emberpup = Titan of place 6 at stage 1; delver = dig floor 15; prismfox = three full Radiant rows; atlas = all eight Titans at stage 3. Blurbs: one sentence, at most 60 characters, warm and a little funny.

## Eggs (`eggs.ts`)
- Kinds `workshop` (every 400 rocks), `place` (a full shelf), `feat` (one named buddy). Odds: workshop 55, 32, 13; place Rare 65, Epic 35; Epic sure after 7 without one.
- An egg hatches after 60 of the player's rocks, the first after 15. Line of 5; a further workshop egg is 40 gems, a feat or place egg always waits (line may grow for them).
- What is inside is decided when the egg is **laid**, from `seed` and a counter, and saved, so a reload changes nothing.
- No repeat inside a rarity until it is complete. A repeat gives that buddy 200 mastery. A buddy without a picture module is not in the pool: `available: ReadonlySet<BuddyId>` is a parameter.
- Simulated with these numbers: 4 of the 13 hatchable buddies at hour 1, 6.7 at 2, 9.6 at 4, all 13 at a median of 8.2 hours. Your test keeps that within 15 %.

## Mastery (`mastery.ts`)
Rocks opened with that buddy as lead: 100, 400, 1,000, 2,200, 4,500. `perkShare(step)`: 0 before step 1, 0.6 from step 1, 1 from step 4. Step 2 a trick, 3 an outfit, 5 the gold aura.
Budget: no perk above 4 % of income. Measured: +4 % on all coins opens place 8 at 564, 576, 597 minutes (window 540 to 660); +8 % gives 537 and breaks it.

## Save (`save.ts`)
```ts
export interface BuddiesSave { owned: Partial<Record<BuddyId, { rocks: number; seen: boolean }>>; lead: BuddyId | null; helpers: BuddyId[]; // at most 2
  eggs: Egg[]; meter: number; laid: number; sinceEpic: number; seed: number; feats: FeatId[]; firstDone: boolean }
export const blankBuddies: () => BuddiesSave;  export function sanitiseBuddies(raw: unknown, chiselLevel: number): BuddiesSave;
export function mergeBuddies(a: BuddiesSave, b: BuddiesSave): BuddiesSave;
```
- An old save without the section: the forms its Buddy level had reached (levels 1, 5, 10, 15, 20: pip, sprocket, golem, sprite, automaton) are owned at once, the highest leads, `firstDone` is true, and it starts with one workshop egg as a welcome.
- Merge: owned joined with the larger `rocks`, feats joined, eggs from the save with the larger `laid`; nothing is paid twice.

## Forging (`forging.ts`) and chapters (`chapters.ts`)
- Nine special hammers, steps at 1,000, 2,500, 5,000 gems; `forgeBonus(state, held)` = 1 % coins a step while held. `forgeSave: Partial<Record<HammerId, 0|1|2|3>>`, merge takes the larger.
- `roadHammer(owned, step)`: not owned gives the hammer; owned gives the next step and 100 gems; at step 3 gives 500 gems.
- `chapterOf(state, place)`: five ticks: 6 crystals, 4 stars, Titan stage 1, Titan stage 3, full Radiant row. Place 9 has no Titan: 300 and 1,000 cracks there instead. `prizes`: at 3 ticks the bench trophy, at 5 the hammer stand and a place egg. `paid: Record<place, 0|3|5>`, merge takes the larger. Export `ChapterView = { place: number; ticks: readonly { id: string; done: boolean; have: number; need: number }[]; done: number; paid: 0|3|5 }`: `wire`, `journey` and `rewards` read this.

## Look at, to judge
Print one simulated player's first ten hours: when each egg landed, hatched and what it held. Read it as a player: is there ever an hour without news?

## If time runs short
Leave out `roadHammer` last cases and blurbs beyond one draft. Never leave out sanitise and merge.

## Files
- Yours: src/buddy/roster.ts, src/buddy/eggs.ts, src/buddy/mastery.ts, src/buddy/save.ts, src/game/forging.ts, src/game/chapters.ts (all new)
- Yours: tests/eggs.test.ts, tests/mastery.test.ts, tests/forging.test.ts, tests/chapters.test.ts (new)
- Not yours in this batch: rules: types.ts, engine.ts, balance.ts, debugHook.ts, storage.ts, cloud.ts, rewards.ts; kit: kit, drawers.ts, celebrate.ts, styles.css, icons.ts, hud.ts, chrome.css, objective.ts, geode.spec.ts; smooth: main.ts, renderer.ts, sound.ts; registry: vite.art.ts.
- Beside you work: rules, kit, smooth, registry, hammers-a. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-company --emptyOutDir
E2E_PORT=4331 npx playwright test <your specs>
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
