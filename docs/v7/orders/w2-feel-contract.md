# Feel group: the contract the lead lays down BEFORE `break-show`, `fever-streak` and `timing` start

Purpose: the three builders all need the engine, the renderer and the shared types. With this in
place each one fills in its OWN modules and touches shared files only at the seams named in its
order. Everything below compiles and behaves exactly like today until a builder fills it in (every
stub returns the neutral value).

## 1. `src/shared/types.ts`
```ts
export type BreakStyle = 'halves' | 'lid' | 'shatter' | 'peel' | 'spin';
/** How one rock differs from the next of its kind. Fixed by its seed. */
export interface RockLook {
  mirror: boolean;
  tilt: number;        // radians, about -0.14..0.14
  scale: number;       // 0.9..1.12
  hue: number;         // degrees, about -6..6
  breakStyle: BreakStyle;
}
export type NeedlePattern = 'plain' | 'offset' | 'twin' | 'drift' | 'shrink';
/** 0 Small, 1 Fine, 2 Huge, 3 Flawless. */
export type FindQuality = 0 | 1 | 2 | 3;

// Zones: add
  /** Centre of the green, 0..1. 0.5 unless the rock has a pattern. */
  center: number;
  /** A second green of a twin pattern: hitting either counts. */
  second: { center: number; scale: number } | null;   // scale multiplies the half-widths

// ActiveGeode: add
  look: RockLook;
  pattern: NeedlePattern;
  /** Pay for the harder pattern: 1, or 1.25 to 2. Shown on the meter. */
  patternBonus: number;
  /** The rarity really inside when the shell shows a lower one (a rarity jump). Null for most rocks. */
  hidden: Rarity | null;

// CrackResult: add
  look: RockLook;
  /** Grams, for the plate and the records. */
  size: number;
  quality: FindQuality;
  /** Bigger than any earlier find of this crystal. */
  isBest: boolean;
  /** The rarity the shell showed before the jump, or null. `rarity` is always the true one. */
  jumpedFrom: Rarity | null;
  patternBonus: number;
  /** Seconds the find is shown before the next rock drops or an offer opens. */
  showTime: number;

// RenderView: add
  frenzy: FrenzyView | null;
  megaSpots: ReadonlyArray<MegaSpot> | null;
  /** Index of the streak step reached (0 = none) and the next one ahead. */
  streakStep: number;
  streakNext: { at: number; label: string } | null;
  recutStage: { cut: number; maxCuts: number; win: number; lose: number; canBank: boolean } | null;

/** Positions are in rock units: (0, 0) is the rock's centre, 1 is its radius, y down. */
export interface FrenzyRock { id: number; u: number; v: number; r: number; hits: number; hitsNeeded: number; age: number; giant: boolean }
export interface FrenzyView { timeLeft: number; duration: number; total: number; count: number; best: number; rocks: readonly FrenzyRock[] }
export interface MegaSpot { index: number; u: number; v: number; timeLeft: number; hit: boolean }

// GameEvent: add
  | { type: 'streak-step'; step: number; streak: number; rewards: Reward[] }
  | { type: 'streak-drop'; from: number; to: number }
  | { type: 'frenzy-hit'; id: number; broke: boolean; giant: boolean; coins: number; total: number }
  | { type: 'frenzy-end'; total: number; count: number; best: number; isBest: boolean }
  | { type: 'mega-spots'; spots: number }
  | { type: 'mega-spot'; index: number; bonus: number }
  | { type: 'recut-again'; cut: number; win: number; lose: number }
// GameEvent: change
  | { type: 'streak-lost'; from: number; best: number; isBest: boolean }
  | { type: 'recut-result'; success: boolean; coins: number; cut: number; final: boolean }
// payout source: add 'fever'

// Engine: add
  /** A tap on the stage, in rock units. Hits a frenzy rock or a Mega weak spot under it; otherwise the same as tap(). */
  tapAt(u: number, v: number): void;
  /** Take the coins after a winning cut instead of cutting again. */
  recutBank(): void;
// Renderer: add
  /** Shell pixels to rock units, for tapAt. */
  toRock(x: number, y: number): { u: number; v: number };

// SaveState: add (default and sanitise in storage.ts)
  records: { bestSize: Record<string, number>; bestFever: number; bestStreak: number; bestRecut: number };
```
`src/main.ts` pointerdown: when no secret is hit, `const p = renderer.toRock(x, y); engine.tapAt(p.u, p.v)`.
The CRACK button and the keyboard keep calling `engine.tap()`.

## 2. Stub modules (lead creates them; each builder then owns its own)
| Module | Owner | Exports the engine calls |
|---|---|---|
| `src/game/find.ts` | `break-show` | `rollLook(seed, tier, grade?) : RockLook` (stub: no mirror, 0 tilt, scale 1, hue 0, `'halves'`); `rollFind(rand, crystal, grade) : { size, quality }` (stub: 100, 1); `findMult(quality) : number` (stub 1); `disguise(rand, rarity) : Rarity | null` (stub null: the shell shows the true rarity); `showTime(result) : number` (stub: today's `SPLIT_TIME` rules) |
| `src/game/pattern.ts` | `timing` | `rollPattern(rand, tier, geode) : { pattern, bonus }` (stub `'plain'`, 1); `applyPattern(zones, geode, time, hitsDone) : Zones` (stub: sets `center 0.5`, `second null`); `needleSpeedFor(tier, streakStep) : number` (stub: today's `needleSpeed(tier)`) |
| `src/game/streak.ts` | `fever-streak` | `STREAK_STEPS : readonly number[]` (stub `[]`); `stepAt(streak) : number`; `stepRewards(step) : Reward[]`; `afterGood(streak) : number` (stub 0: a Good ends the streak as today); `streakNext(streak)` |
| `src/game/frenzy.ts` | `fever-streak` | `createFrenzy(deps) : Frenzy | null` (stub null: Gold Fever plays as today) with `update(dt)`, `tap()`, `tapAt(u, v)`, `view() : FrenzyView`, `done() : boolean` |
| `src/game/megaSpots.ts` | `fever-streak` | `megaSpotsFor(geode, hit) : MegaSpot[]` (stub `[]`) |
Engine seams the lead wires once: `makeGeode` calls `rollLook`, `rollPattern`, `disguise`;
`refreshZones` ends with `applyPattern`; `gradeForNeedle` measures from `z.center` (and `z.second`);
`finalImpact` fills the new `CrackResult` fields from `rollFind`, records `bestSize`, multiplies coins
by `findMult(quality) * patternBonus`, and the split lasts `showTime(result)`; `scoreStreak` uses
`afterGood`, emits `streak-step` and pays `stepRewards` through `grant()`; `startFever` asks
`createFrenzy` and, if it returns one, routes `tap`, `tapAt` and `step` to it until `done()`.

## 3. `src/render/layers.ts` (lead creates; `renderer.ts` calls it)
```ts
export interface StageLayer {
  handle?(e: GameEvent, view: RenderView, stage: Stage): void;
  update?(dt: number, view: RenderView, stage: Stage): void;
  /** Behind the rock, after the scenery and bench. */
  drawBack?(ctx: CanvasRenderingContext2D, view: RenderView, stage: Stage, layout: Layout): void;
  /** In front of the rock and hammer, under the headline words. */
  drawFront?(ctx: CanvasRenderingContext2D, view: RenderView, stage: Stage, layout: Layout): void;
  /** True hides the normal rock, hammer and meter this frame (Gold Fever frenzy). */
  takesStage?(view: RenderView): boolean;
}
export function addLayer(layer: StageLayer): void;
export const layers: readonly StageLayer[];
```
Layers register themselves on import from `renderer.ts` in this order: `fxFrenzy`, `fxMega`,
`fxStreak`, `fxRecut`, later `fxMole`. Every layer keeps the hot-path rules (no allocation, gradient,
shadowBlur or filter per frame).

## 4. Who may touch which shared file in wave 2
| File | Owner | Others |
|---|---|---|
| `src/render/renderer.ts` | `break-show` | `fever-streak`: only the rock radius at about line 344 (Mega scale). `timing`: none |
| `src/render/fxCelebrations.ts` | `break-show` | `fever-streak` removes the old `fever-start`, `fever-end`, `streak-lost`, `streak-saved` cases; `timing` removes the old `recut-*` cases. Removal only |
| `src/game/engine.ts` | lead | `break-show`: `finalImpact`, `collect`, offer timing. `fever-streak`: `startFever`, `endFever`, `scoreStreak`, the Mega branch of `impact`. `timing`: `refreshZones`, `resolveDial`, `startRecut`, `sellOffer` |
| `src/game/balance.ts` | lead | `fever-streak`: `streakMult`, `FEVER_*`, `MEGA_*`. `timing`: `zonesFor`, `gradeForNeedle`, `needleSpeed`, `RECUT_*`. `break-show`: `SPLIT_TIME`, `FEVER_SPLIT_TIME` |
| `src/ui/hud.ts` | lead | `break-show`: the coin and gem pill roll (about line 606). `fever-streak`: the streak badge |
| `src/ui/dock.ts` | `timing` (the Sell or Re-cut panel) | `fever-streak`: the CRACK button's fever state only |
| `tests/pacing.ts` | lead | `timing`: the bot aims at `zones.center`. `fever-streak`: the bot taps through a frenzy |
| `src/game/timingBar.ts` | `timing` | none |
