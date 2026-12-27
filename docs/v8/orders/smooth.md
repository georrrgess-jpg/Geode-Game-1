# smooth: No stall, no stutter

Batch B0. Light on the machine. Needs nothing before it. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13, then this.

**Goal.** Remove the freeze on Play, the hitch at the first tap and the pictures made inside a break, and make slow phones recover in three seconds.

**What the player feels:** they tap Play and the bench is simply there; the first strike sounds at once; nothing catches.

## Measured today (thread time; a phone is about 3 to 4 times slower)
| Moment | Screens of paint a frame | Worst main task |
|---|---|---|
| First 4 s after Play | 2.7 | **218 ms** in one frame, 182 of it script |
| Bench, idle | 3.6 to 4.3 | 71 |
| Break, Mythic; Mega | 8.1; 8.8 at most | 95 |
| Gold Fever | **7.5, up to 10** | |

- In the first strike: reverb tails 792 ms, sound graph 404, blobs 330 (wall time on a busy machine).
- Decoded pictures 102 MB at the title and 290 MB after a vault opening; `dropSprites` is only ever called for `intro/`.
- The quality watcher ignores 10 s, then needs 12 s more, and never helps a phone stuck at 33 ms.

## Build
1. **Prepare before Play.** `renderer.prepare(view): boolean` does one step of at most 4 ms: room (the path `background.ts` uses for travel, a part a frame), meter, waiting rock, hammer, then the rehearsal steps. `main.ts` calls it in idle slices as soon as the title menu stands. Play hands over when it returns true, or after 400 ms of its closing animation. The HUD is `visibility: hidden` and not updated while the title covers it.
2. **Rehearsal.** The known fault: the picture made inside a break is the strip of tumbling stones of a buddy's chips. `bgChips.ts` uses `shade(shell, 0.12)`, `0.2` and `0.25`; only 0.2 is rehearsed. Export `CHIP_SHADES = [0.12, 0.2, 0.25]`, use it in all three places, and add one rehearsal step per shade and stone kind, plus `glowSprite('#F3DFC0')`. A strip is 25,600 px against a ration of 24,000: one a frame.
   Add the idle emitters of special rocks: flame `#FF6A1F`, flare `#AFC4FF`, the shafts. Safety net: during a split `drawOne` uses the nearest ready strip of the same place and never paints.
   Export `rehearse(name, step)` so later effect modules can add their own pictures.
3. **Sound in the first tap** (`sound.ts`): in the gesture only create, resume and start one silent sample. Dry path on the next task. Reverb tails for the real sample rate in slices of 6 ms, connected no sooner than 3 s after the last tap and never while a rock is open.
4. **Packs** (`pack.ts`): make each blob address when it is first asked for, not all at once. `loadPack` resolves when the text is there. Decode with `decode()` off the frame.
5. **Memory** (`sprites.ts`): `keep(group)` and `release(group)`; bench stays; other groups leave 30 s after their screen closes; Titan, dig and place keep only the current one. Fetching ahead keeps bytes, not images. Budget 120 MB decoded, 45 MB of canvases; `sprites.weight()` reports both for the test.
6. **Quality watcher.** Judge from 2 s after Play on the median of 30 frames; two bad medians step down (about 3 s). Steady 33 ms: try lean once, keep it if the median improves by 4 ms. Remember the step in its own `localStorage` key, not in the save. Frames in which a menu was built do not count.
7. **Gold Fever at four screens.** Bake the gold room once onto the held-room canvas during the 0.3 s fade, then copy it. Two beams at half resolution, one tint. The white flash becomes one DOM layer whose opacity moves, at most 0.35.
8. **Layout reads:** sizes from a `ResizeObserver`, never `clientWidth` in a frame.

`intro-title` rebuilds the film next batch: leave `src/intro/` alone apart from calling the new hand-over in `main.ts`.

## Contracts
```ts
// `rules` owns src/shared/types.ts this batch and adds this line for you in its first ten minutes
interface Renderer { prepare?(view: RenderView): boolean; /* the rest as today */ }
export function keep(group: string): Promise<void>;  export function release(group: string, afterSeconds?: number): void;
```

## Tests
- `paint-budget.spec.ts`: wrap `drawImage` and `fillRect`, count screens a frame: bench 4, break 6, fever 4. It must run in under a minute.
- `break-cost.spec.ts`: after `rehearsed` is true call every chip emitter for every shade and stone kind and expect zero new canvases, so no luck is needed.
- Worst main task from Play to 4 s later under 30 ms of thread time, measured from a trace.

## Look at, to judge
A trace of Play before and after. A film strip of the first strike of a session: no repeated frame.

## If time runs short
Leave out point 5's bitmaps and point 7's beams. Never leave out 1, 2 and 3.

## Files
- Yours: src/render/rehearsal.ts, src/render/quality.ts, src/render/sprites.ts, src/shared/pack.ts, src/render/bgChips.ts, src/render/background.ts, src/render/fxAtmosphere.ts, src/render/blit.ts
- Yours: tests/quality.test.ts, tests/e2e/break-cost.spec.ts, tests/e2e/paint-budget.spec.ts (new)
- Yours in this batch, shared later: `src/main.ts`, `src/render/renderer.ts`, `src/audio/sound.ts`. Small edits, keep what others wrote.
- Not yours in this batch: rules: types.ts, engine.ts, balance.ts, debugHook.ts, storage.ts, cloud.ts, rewards.ts; kit: kit, drawers.ts, celebrate.ts, styles.css, icons.ts, hud.ts, chrome.css, objective.ts, geode.spec.ts; registry: vite.art.ts.
- Beside you work: rules, company, kit, registry, hammers-a. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-smooth --emptyOutDir
E2E_PORT=4333 npx playwright test <your specs>
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
