# kit: The page, the buttons and one reward frame that always fits

Batch B0. Light on the machine. Needs nothing before it. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 4 for this job, then this.

**Goal.** Give every menu one calm full-page frame, one set of buttons and sizes, and give every reward pop-up one frame that cannot be cut off.

**What the player feels:** menus open to content instead of trim, and no reward is ever cut again.

## Measured today
- Every menu spends its first 114 of 745 px on trim (92 of 568): dimmed bench, a 72 px header with a round icon, winged jewel, plaque, wallet, a gold rail, two borders.
- The level 10 reward pushes its button off the screen: 49 px over on 375x667, 8 px over on 390x745 (button bottom 753 of 745). Cause: `.k-level .reveal-col` is `flex-start` in a clipped box; the stage is `min(84cqw, 36cqh, 340px)` and will not shrink; the gate never opens a `.reveal`.
- "Open 10" is split by its own fill: at 320 it reads "pen 10". Sixteen text sizes stand on the late main screen.
- A tap on a menu costs 45 to 80 ms before anything moves (goals 80, skills 76, map 71): `drawers.ts` empties and rebuilds the whole sheet inside the tap, and layout is computed twice.
- Slam-in words overflow: "Skill learned!" is 485 px wide in 390; it starts at scale 2.8.

## Build
1. **Tokens** in `styles.css` `:root` from the design: palette, six type sizes `--t11 --t13 --t16 --t20 --t26 --t38`, spacing, corner radii, curves `--ease-page --ease-land`, times. Same values for the canvas in `theme.ts`. Old token names stay as aliases.
2. **Page** in `kit.ts` and `kit.css`: `page({ title, currency?: 'gems'|'coins'|'keys'|'points', body, foot?, tabs? })`. Full screen; header 56 px (48 below 600 px of height) plus safe area; title 22 px plain at left 16; one pill 34 high; close 44x44 at the right; one 2 px brass line. No jewel, wings, icon or plaque.
   Below: walnut page, content, optional pinned foot. `tabs` are two or three words of 44 px height with one sliding brass underline and at most one gold dot.
   Upgrades keep a bottom sheet of at most 78 % height with the same header.
3. **Buttons** `button({ kind: 'go'|'claim'|'later'|'quiet', label, price?, note? })`: solid green, solid gold, slate with a readable "300K short", text only. State text `stateLine('In your hand')` never has a button's shape. No fill inside any button; `meter(have, need)` is an 8 px bar with "3 of 10 keys" under it.
4. **Opening a page** (`drawers.ts`): in the tap only frame, title and close, and the slide starts; next frame the first screenful; the rest in slices of 6 ms with fixed heights. `contain: layout paint style`. A `patch()` hook next to `render()`: a sheet that has it is not rebuilt on refresh. Closing hides and keeps the last two pages. Budget 16 ms in the tap.
5. **Scrollers:** one class `.scroller`: `overflow-y: auto; overflow-x: clip; overscroll-behavior: contain`. No `content-visibility` anywhere in `src`: the vault list grew 26 px under the finger because of it. Lint it in a unit test.
6. **Reward frame** (`frame.ts`): `rewardFrame({ kicker, title, picture, lines, chips, buttons })` = `grid-template-rows: auto minmax(0,1fr) auto`. Foot: buttons 54 px, always visible, 16 px plus safe area. Only the picture row shrinks, to no less than 120 px; below that drop the kicker first. Up to three chips in **one** row, icon over a 12 px word. Size by container height, no breakpoint.
   Move all 13 `Reveal` kinds, chest, daily gift, buddy, prestige and the pass prize into it. Do not redesign the scenes inside: orders `rewards` and `chest-gifts` do.
7. **Words that slam in** start at `min(1.6, room / width)`: helper `slam(el)`. Force comes from a 60 ms overshoot and a ring.
8. **Stage voice** (`voice.ts`), one queue for the bench: `say({ kind: 'verdict'|'find'|'offer'|'tip'|'toast'|'news', seconds, show, hide })`, `voice.busy()`, `voice.rockOpen(on)`. Higher kinds send lower ones away in 120 ms; tips, toasts and news wait until the rock has been idle 600 ms. Move the toasts in `hud.ts` onto it now; `break` and `stage` use it next batch.
9. **Clamp words:** levels above their cap read "Level 22, highest", never "22 / 20".
10. **Debug:** `forceReveal(kind, { longest?: boolean })`. `rules` owns `debugHook.ts`; export `forceReveal` from `celebrate.ts` and send the one line.

## Contracts
```ts
export function page(o: PageOptions): Page;            // Page: { el, body, foot, tab(i), patch(fn), close() }
export function button(o: ButtonOptions): HTMLButtonElement;  export function stateLine(text: string): HTMLElement;
export function meter(have: number, need: number, words?: string): Meter;   // Meter: { el, set(have, need) }
export function rewardFrame(o: RewardOptions): RewardFrame;   // { el, picture, close(): Promise<void> }
export const voice: { say(v: VoiceLine): () => void; busy(): boolean; rockOpen(on: boolean): void };
```
Later orders import only these; keep the signatures once the batch is over.

## Tests to add to the layout gate
Every reward kind at seven sizes with the longest content (levels 10, 20, 30): every button wholly inside the shell minus 8 px. In motion: pause `document.getAnimations()`, step `currentTime` in tenths, no text or button outside its clipping box by more than 3 px. Every scroller: height identical after a walk down and up; `scrollWidth === clientWidth`.

## Look at, to judge
Contact sheet of all menus before and after at 390x745 and 320x568. The header must disappear from attention; the first real thing must begin at y 56.

## If time runs short
Keep old bodies inside the new page and leave their restyling to their own orders. Never leave out points 4, 6 and 8.

## Files
- Yours: src/ui/dom.ts, src/ui/text.ts, src/shared/theme.ts, src/ui/frame.ts (new), src/ui/voice.ts (new), src/ui/celebrate.css, src/ui/rewardModals.ts, src/ui/rewardScene.ts, src/ui/rewards.css
- Yours: tests/e2e/layout-gate.spec.ts, tests/css-scope.test.ts
- Yours in this batch, shared later: `src/ui/kit.ts, kit.css`, `src/ui/drawers.ts`, `src/ui/celebrate.ts`, `src/styles.css`, `src/ui/icons.ts`, `src/ui/hud.ts`, `src/ui/chrome.css`, `src/ui/objective.ts`, `tests/e2e/geode.spec.ts`. Small edits, keep what others wrote.
- Not yours in this batch: rules: types.ts, engine.ts, balance.ts, debugHook.ts, storage.ts, cloud.ts, rewards.ts; smooth: main.ts, renderer.ts, sound.ts; registry: vite.art.ts.
- Beside you work: rules, company, smooth, registry, hammers-a. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-kit --emptyOutDir
E2E_PORT=4332 npx playwright test <your specs>
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
