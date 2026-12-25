"""Lays the wave 2 feel contract into a checkout: python contract.py <root>. Fails loudly on a missing anchor."""
import os, re, sys
root = sys.argv[1]
def rd(p): return open(os.path.join(root, p)).read()
def wr(p, s):
    os.makedirs(os.path.dirname(os.path.join(root, p)), exist_ok=True); open(os.path.join(root, p), 'w').write(s)
problems = []
def edit(p, pairs):
    s = rd(p)
    for old, new in pairs:
        if s.count(old) != 1: problems.append(f'{p}: {s.count(old)}x {old[:90]!r}'); continue
        s = s.replace(old, new)
    return p, s
out = []

# ------------------------------------------------------------------ types
out.append(edit('src/shared/types.ts', [
 ("export interface ActiveGeode {\n", '''export type BreakStyle = 'halves' | 'lid' | 'shatter' | 'peel' | 'spin';
/** How one rock differs from the next of its kind. Fixed by its seed. */
export interface RockLook {
  mirror: boolean;
  tilt: number; // radians, about -0.14..0.14
  scale: number; // 0.9..1.12
  hue: number; // degrees, about -6..6
  breakStyle: BreakStyle;
}
export type NeedlePattern = 'plain' | 'offset' | 'twin' | 'drift' | 'shrink';
/** 0 Small, 1 Fine, 2 Huge, 3 Flawless. */
export type FindQuality = 0 | 1 | 2 | 3;

/** Positions are in rock units: (0, 0) is the rock's centre, 1 is its radius, y down. */
export interface FrenzyRock {
  id: number;
  u: number;
  v: number;
  r: number;
  hits: number;
  hitsNeeded: number;
  age: number;
  giant: boolean;
}
export interface FrenzyView {
  timeLeft: number;
  duration: number;
  total: number;
  count: number;
  best: number;
  rocks: readonly FrenzyRock[];
}
export interface MegaSpot {
  index: number;
  u: number;
  v: number;
  timeLeft: number;
  hit: boolean;
}

/** The mole's crossing: `t` runs 0..1, and what rides in the cart is seen from the start. */
export interface CritterView {
  t: number;
  prize: Reward;
  golden: boolean;
}
/** Everything the Crystals sheet says about Radiant finds. */
export interface RadiantInfo {
  open: boolean;
  /** Cracks since the last one, and the count at which the next is certain. */
  dry: number;
  sureAt: number;
  /** Chance of each rarity on a Perfect opening hit, 0..1. */
  odds: Record<Rarity, number>;
  /** Radiant kinds found at each place, in place order, and whether the row is full. */
  rows: { found: number; full: boolean }[];
}

export interface ActiveGeode {
'''),
 ("  twinCrystalId: string | null; // the second crystal of a twin rock\n}", '''  twinCrystalId: string | null; // the second crystal of a twin rock
  look: RockLook;
  pattern: NeedlePattern;
  /** Pay for the harder pattern: 1, or 1.25 to 2. Shown on the meter. */
  patternBonus: number;
  /** The rarity really inside when the shell shows a lower one (a rarity jump). Null for most rocks. */
  hidden: Rarity | null;
}'''),
 ("  radiant: boolean;\n  isNewRadiant: boolean;\n}", '''  radiant: boolean;
  isNewRadiant: boolean;
  look: RockLook;
  /** Grams, for the plate and the records. */
  size: number;
  quality: FindQuality;
  /** Bigger than any earlier find of this crystal (never true for the first). */
  isBest: boolean;
  /** The rarity the shell showed before the jump, or null. `rarity` is always the true one. */
  jumpedFrom: Rarity | null;
  patternBonus: number;
  /** Seconds the find is shown before the next rock drops or an offer opens. */
  showTime: number;
}'''),
 ("| 'titan' | 'critter' | 'pass' }", "| 'titan' | 'critter' | 'pass' | 'fever' }"),
 ("  | { type: 'recut-result'; success: boolean; coins: number }", "  | { type: 'recut-result'; success: boolean; coins: number; cut: number; final: boolean }"),
 ("  | { type: 'streak-lost'; from: number }", "  | { type: 'streak-lost'; from: number; best: number; isBest: boolean }"),
 ("  | { type: 'pass-xp'; xp: number; level: number }", '''  /** A step of the streak ladder was reached and paid. */
  | { type: 'streak-step'; step: number; streak: number; rewards: Reward[] }
  /** A Good hit cost part of the streak, not all of it. */
  | { type: 'streak-drop'; from: number; to: number }
  | { type: 'frenzy-hit'; id: number; broke: boolean; giant: boolean; coins: number; total: number }
  | { type: 'frenzy-end'; total: number; count: number; best: number; isBest: boolean }
  | { type: 'mega-spots'; spots: number }
  | { type: 'mega-spot'; index: number; bonus: number }
  | { type: 'recut-again'; cut: number; win: number; lose: number }
  | { type: 'pass-xp'; xp: number; level: number }'''),
 ("  /** Half-widths around the bar centre 0.5, in normalized bar units. */", '''  /** Centre of the green, 0..1. 0.5 unless the rock has a pattern. */
  center: number;
  /** A second green of a twin pattern: hitting either counts. `scale` multiplies the half-widths. */
  second: { center: number; scale: number } | null;
  /** Half-widths around the centre, in normalized bar units. */'''),
 ("  buddyBonus: number; // extra payout those chips have earned, 0.2 = +20%\n}", '''  buddyBonus: number; // extra payout those chips have earned, 0.2 = +20%
  // ---- v7 ----
  frenzy: FrenzyView | null;
  megaSpots: readonly MegaSpot[] | null;
  /** The step of the streak ladder reached (0 = none) and the next one ahead. */
  streakStep: number;
  streakNext: { at: number; label: string } | null;
  recutStage: { cut: number; maxCuts: number; win: number; lose: number; canBank: boolean } | null;
  /** The cart mole while he crosses the bench. */
  critter: CritterView | null;
}'''),
 ("  tap(): void;\n", '''  tap(): void;
  /** A tap on the stage, in rock units. Hits a frenzy rock or a Mega weak spot under it; otherwise the same as tap(). */
  tapAt(u: number, v: number): void;
  /** Take the coins after a winning cut instead of cutting again. */
  recutBank(): void;
  /** The mole was tapped. */
  claimCritter(): void;
  radiantInfo(): RadiantInfo;
'''),
 ("  pointer(x: number, y: number, view: RenderView): SecretId | null;", "  pointer(x: number, y: number, view: RenderView): SecretId | 'critter' | 'block' | null;"),
 ("  onPickup(fn: (kind: 'coin' | 'gem') => void): void;\n", '''  /** Shell pixels to rock units, for Engine.tapAt. */
  toRock(x: number, y: number): { u: number; v: number };
  onPickup(fn: (kind: 'coin' | 'gem') => void): void;
'''),
 ("  critter: { caught: number; lastAt: number };\n", '''  critter: { caught: number; lastAt: number };
  /** Personal bests. bestSize: crystalId -> grams. */
  records: { bestSize: Record<string, number>; bestFever: number; bestStreak: number; bestRecut: number };
'''),
]))

p, s = out[-1]
s = s.replace("  readonly needle: number;\n", "  readonly needle: number;\n  /** Where the green sits on the meter now: tests aim here. */\n  readonly aim: number;\n", 1)
out[-1] = (p, s)
out.append(edit('tests/harness.ts', [("const d = Math.abs(v.needle - 0.5);", "const d = Math.abs(v.needle - v.zones.center);")]))
out.append(edit('tests/e2e/geode.spec.ts', [
 ("Math.abs(game.needle - 0.5) <= 0.04", "Math.abs(game.needle - game.aim) <= 0.04"),
 ("Math.abs(window.__GEODE_DEBUG__!.needle - 0.5) < 0.08", "Math.abs(window.__GEODE_DEBUG__!.needle - window.__GEODE_DEBUG__!.aim) < 0.08"),
]))

# ------------------------------------------------------------------ save
s_path = 'src/save/storage.ts'
s = rd(s_path)
d = "critter: { caught: 0, lastAt: 0 },\n"
if s.count(d) != 1: problems.append('storage default critter')
s = s.replace(d, d + "    records: { bestSize: {}, bestFever: 0, bestStreak: 0, bestRecut: 0 },\n")
a = "    critter: { caught: int(critter.caught, 0, MAX_AMOUNT), lastAt: int(critter.lastAt, 0, MAX_AMOUNT) },\n"
if s.count(a) != 1: problems.append('storage sanitize critter')
s = s.replace(a, a + '''    records: {
      bestSize: crystalCounts(records.bestSize),
      bestFever: int(records.bestFever, 0, MAX_AMOUNT),
      bestStreak: int(records.bestStreak, 0, MAX_AMOUNT),
      bestRecut: int(records.bestRecut, 0, MAX_AMOUNT),
    },
''')
a = "  const critter = isRecord(raw.critter) ? raw.critter : {};\n"
if s.count(a) != 1: problems.append('storage critter const')
s = s.replace(a, a + "  const records = isRecord(raw.records) ? raw.records : {};\n")
out.append((s_path, s))

# ------------------------------------------------------------------ balance
out.append(edit('src/game/balance.ts', [
 ("    jackpotHalf: jackpotHalf(opts.hammerLevel, opts.hammer),\n", "    center: 0.5,\n    second: null,\n    jackpotHalf: jackpotHalf(opts.hammerLevel, opts.hammer),\n"),
 ('''  const d = Math.abs(needle - 0.5);
''', '''  let d = Math.abs(needle - z.center);
  // the second green of a twin pattern may be narrower: measure it on the first one's scale
  if (z.second) d = Math.min(d, Math.abs(needle - z.second.center) / z.second.scale);
'''),
]))

# ------------------------------------------------------------------ stubs
wr_list = {
'src/game/find.ts': '''/**
 * What makes one find differ from the next: the rock's look, the crystal's size and quality, the
 * rarity jump and how long the find is shown.
 */
import type { CrackResult, CrystalDef, FindQuality, HitGrade, Rarity, RockLook } from '../shared/types';
import { FEVER_SPLIT_TIME, SPLIT_TIME } from './balance';

/** Fixed by the seed, so a rock keeps its look through a reload or a redraw. */
export function rollLook(_seed: number, _tier: number): RockLook {
  return { mirror: false, tilt: 0, scale: 1, hue: 0, breakStyle: 'halves' };
}

export function rollFind(_rng: () => number, _crystal: CrystalDef, _grade: HitGrade): { size: number; quality: FindQuality } {
  return { size: 100, quality: 1 };
}

/** What a find of this quality pays on top. */
export function findMult(_quality: FindQuality): number {
  return 1;
}

/** The lower rarity the shell shows for a rock that will jump, or null when it shows the truth. */
export function disguise(_rng: () => number, _rarity: Rarity): Rarity | null {
  return null;
}

/** Seconds from the final impact to the next rock. */
export function showTime(_result: Omit<CrackResult, 'showTime'>, fever: boolean): number {
  return fever ? FEVER_SPLIT_TIME : SPLIT_TIME;
}
''',
'src/game/pattern.ts': '''/** Where the green sits on the timing meter, and how fast the needle runs. */
import type { ActiveGeode, NeedlePattern, Zones } from '../shared/types';
import { needleSpeed } from './balance';

export interface PatternRoll {
  pattern: NeedlePattern;
  bonus: number;
}

/** The pattern of a new rock. `special` rocks (Mega, golden, lesson) may ask for plain ones. */
export function rollPattern(_rng: () => number, _tier: number, _rock: Pick<ActiveGeode, 'seed' | 'isMega' | 'isGolden' | 'trait'>): PatternRoll {
  return { pattern: 'plain', bonus: 1 };
}

/** Move the greens of `zones` for this rock at this moment. Changes and returns the object it is given. */
export function applyPattern(zones: Zones, _geode: ActiveGeode, _age: number): Zones {
  zones.center = 0.5;
  zones.second = null;
  return zones;
}

export const needleSpeedFor = (tier: number, _streakStep: number): number => needleSpeed(tier);
''',
'src/game/streak.ts': '''/** The streak ladder: prizes on the way up, and what a Good hit costs. */
import type { Reward } from '../shared/types';

/** Streak lengths that pay a prize, in order. */
export const STREAK_STEPS: readonly number[] = [];

/** How many steps a streak of this length has reached. */
export function stepAt(streak: number): number {
  let n = 0;
  while (n < STREAK_STEPS.length && streak >= STREAK_STEPS[n]!) n++;
  return n;
}

export function stepRewards(_step: number): Reward[] {
  return [];
}

/** What is left of a streak after a Good hit. 0 ends it. */
export function afterGood(_streak: number): number {
  return 0;
}

/** The next prize ahead, or null when there is none. */
export function streakNext(_streak: number): { at: number; label: string } | null {
  return null;
}
''',
'src/game/frenzy.ts': '''/** Gold Fever as a frenzy: no needle, every tap is a strike, gold rocks pour in. */
import type { FrenzyView } from '../shared/types';

export interface FrenzyDeps {
  rng: () => number;
  duration: number;
  /** What one normal crack pays right now. */
  worth: number;
  best: number;
  tier: number;
}

export interface FrenzyHit {
  id: number;
  broke: boolean;
  giant: boolean;
  coins: number;
  total: number;
}

export interface Frenzy {
  update(dt: number): void;
  /** A strike without a place (the CRACK button, the keyboard): hits the ripest rock. */
  tap(): FrenzyHit | null;
  /** A strike on the stage, in rock units. */
  tapAt(u: number, v: number): FrenzyHit | null;
  view(): FrenzyView;
  done(): boolean;
}

/** Null: Gold Fever plays with the needle, as it always did. */
export function createFrenzy(_deps: FrenzyDeps): Frenzy | null {
  return null;
}
''',
'src/game/megaSpots.ts': '''/** Weak spots that open on a Mega-Geode between its hits. */
import type { ActiveGeode, MegaSpot } from '../shared/types';

/** Added to the payout for each spot tapped. */
export const MEGA_SPOT_BONUS = 0.1;

/** The spots that open after hit number `hit`. */
export function megaSpotsFor(_geode: ActiveGeode, _hit: number): MegaSpot[] {
  return [];
}

/** The spot under a tap in rock units, or null. */
export function spotUnder(spots: readonly MegaSpot[], u: number, v: number, reach = 0.32): MegaSpot | null {
  let best: MegaSpot | null = null;
  let near = reach;
  for (const s of spots) {
    if (s.hit || s.timeLeft <= 0) continue;
    const d = Math.hypot(s.u - u, s.v - v);
    if (d < near) {
      near = d;
      best = s;
    }
  }
  return best;
}
''',
'src/game/radiant.ts': '''/** Radiant crystals: a rare shining version of each crystal the player has already found. */
import type { CrystalDef, HitGrade, RadiantInfo, Rarity, SaveState } from '../shared/types';
import { MAX_TIER } from '../data/catalog';

/** A Radiant find pays this many times its crack. */
export const RADIANT_PAY = 3;

/** Whether this find is Radiant. Reads the save, never writes it. */
export function rollRadiant(_state: SaveState, _rng: () => number, _crystal: CrystalDef, _rarity: Rarity, _grade: HitGrade): boolean {
  return false;
}

/** What the full Radiant rows add to all coins: 1 = nothing yet. */
export function radiantMult(_state: SaveState): number {
  return 1;
}

export function radiantInfo(state: SaveState): RadiantInfo {
  return {
    open: false,
    dry: state.radiantDry,
    sureAt: 200,
    odds: { COMMON: 0, RARE: 0, EPIC: 0, MYTHIC: 0 },
    rows: Array.from({ length: MAX_TIER }, () => ({ found: 0, full: false })),
  };
}
''',
'src/game/critter.ts': '''/** The cart mole: when he comes, what he carries and how long he stays. */
import type { CritterView, Reward } from '../shared/types';

export interface CritterDeps {
  rng: () => number;
  /** Coins of one normal crack now. */
  worth(): number;
  /** His prize is chosen: the engine saves. */
  chosen(): void;
}

export interface Critter {
  /** `playing`: tapped lately, and nothing on stage that he must stay clear of. */
  update(dt: number, playing: boolean): void;
  view(): CritterView | null;
  /** Caught: his prize, or null when he is not here. */
  claim(): Reward | null;
}

export function createCritter(_deps: CritterDeps): Critter {
  return { update() {}, view: () => null, claim: () => null };
}
''',
'src/render/fxRadiant.ts': '''/** The break of a Radiant crystal. */
import { addLayer } from './layers';

addLayer({});
''',
'src/render/fxMole.ts': '''/** The cart mole crossing the bench. */
import { addLayer } from './layers';

addLayer({});
''',
'src/render/fxTrophy.ts': '''/** Titan trophies and pennants on the bench. */
import { addLayer } from './layers';

addLayer({});
''',
'src/render/layers.ts': '''/**
 * Parts of the stage that draw themselves: each registers here and the renderer calls it in order.
 * Hot path: no allocation, gradient, shadowBlur or filter per frame.
 */
import type { GameEvent, Layout, RenderView } from '../shared/types';
import type { Stage } from '../shared/layout';

export interface StageLayer {
  handle?(e: GameEvent, view: RenderView, stage: Stage): void;
  update?(dt: number, view: RenderView, stage: Stage): void;
  /** Behind the rock, after the scenery and bench. */
  drawBack?(ctx: CanvasRenderingContext2D, view: RenderView, stage: Stage, layout: Layout): void;
  /** In front of the rock and hammer, under the headline words. */
  drawFront?(ctx: CanvasRenderingContext2D, view: RenderView, stage: Stage, layout: Layout): void;
  /**
   * A tap in shell pixels, before it can swing the hammer. 'critter' catches the mole, 'block' swallows
   * the tap (nothing swings), null lets it through.
   */
  pointer?(x: number, y: number, view: RenderView, stage: Stage): 'critter' | 'block' | null;
  /** True hides the normal rock, hammer and meter this frame (the Gold Fever frenzy). */
  takesStage?(view: RenderView): boolean;
}

const list: StageLayer[] = [];
export const layers: readonly StageLayer[] = list;

export function addLayer(layer: StageLayer): void {
  list.push(layer);
}

export const stageTaken = (view: RenderView): boolean => list.some((l) => l.takesStage?.(view) === true);
''',
'src/render/fxFrenzy.ts': '''/** The Gold Fever frenzy on the stage. */
import { addLayer } from './layers';

addLayer({});
''',
'src/render/fxMega.ts': '''/** The Mega-Geode's weak spots and hit pips. */
import { addLayer } from './layers';

addLayer({});
''',
'src/render/fxStreak.ts': '''/** The streak ladder on the stage: steps reached, drops and losses. */
import { addLayer } from './layers';

addLayer({});
''',
'src/render/fxRecut.ts': '''/** The Re-cut wheel's stage show. */
import { addLayer } from './layers';

addLayer({});
''',
}

# ------------------------------------------------------------------ engine
out.append(edit('src/game/engine.ts', [
 ("import { installDebugHook } from './debugHook';\n", '''import { installDebugHook } from './debugHook';
import { createCritter } from './critter';
import { disguise, findMult, rollFind, rollLook, showTime } from './find';
import { createFrenzy, type Frenzy, type FrenzyHit } from './frenzy';
import { MEGA_SPOT_BONUS, megaSpotsFor, spotUnder } from './megaSpots';
import { applyPattern, needleSpeedFor, rollPattern } from './pattern';
import { RADIANT_PAY, radiantInfo, radiantMult, rollRadiant } from './radiant';
import { afterGood, stepAt, stepRewards, streakNext } from './streak';
'''),
 ("GoalType, HitGrade, MasteryInfo,", "GoalType, HitGrade, MasteryInfo, MegaSpot,"),
 ("SkillsInfo, SkillView, UpgradeKind, UpgradeLimit,\n", "SkillsInfo, SkillView, UpgradeKind, UpgradeLimit, Zones,\n"),
 ("  let streak = 0;\n", '''  let frenzy: Frenzy | null = null;
  let spots: MegaSpot[] = [];
  let spotBonus = 0; // earned on the weak spots of the rock on the bench
  let streak = 0;
  let stepPaid = 0; // highest step of the ladder paid since the streak began
  let streakIsBest = false; // this streak has passed the longest one ever
  let lastTapAt = -1e9; // in seconds of play
  const mole = createCritter({ rng, worth: () => worthAt(), chosen: () => save() });
'''),
 ("  const globalMult = (): number =>\n    B.globalCoinMult({\n", "  const globalMult = (): number =>\n    radiantMult(state) * B.globalCoinMult({\n"),
 ("  const zones = { jackpotHalf: 0, perfectHalf: 0, goodHalf: 0 };\n", "  const zones: Zones = { center: 0.5, second: null, jackpotHalf: 0, perfectHalf: 0, goodHalf: 0 };\n"),
 ('''        steady: rank('steady'),
      }),
    );
''', '''        steady: rank('steady'),
      }),
    );
    if (geode) applyPattern(zones, geode, time - geode.spawnedAt);
'''),
 ("    view.buddyForm = B.buddyForm(state.chiselLevel);\n", '''    view.frenzy = frenzy ? frenzy.view() : null;
    view.megaSpots = spots.length > 0 ? spots : null;
    view.streakStep = stepAt(streak);
    view.streakNext = streakNext(streak);
    view.recutStage = null;
    view.critter = mole.view();
    view.buddyForm = B.buddyForm(state.chiselLevel);
'''),
 ('''    const snapshot = held > 0
      ? { ...state, coins: state.coins + held, lifetimeCoins: state.lifetimeCoins + held }
      : state;
''', '''    const owed = held + (frenzy ? Math.floor(frenzy.view().total) : 0);
    const snapshot = owed > 0
      ? { ...state, coins: state.coins + owed, lifetimeCoins: state.lifetimeCoins + owed }
      : state;
'''),
 ("    if (source === 'crack' || source === 'sell' || source === 'recut') {", "    if (source === 'crack' || source === 'sell' || source === 'recut' || source === 'fever') {"),
 ("    emit({ type: 'fever-start', duration: feverLength });\n", '''    emit({ type: 'fever-start', duration: feverLength });
    frenzy = createFrenzy({
      rng, duration: feverLength, worth: worthAt() * B.FEVER_PAYOUT, best: state.records.bestFever, tier: state.selectedTier,
    });
'''),
 ('''    feverActive = false;
    feverLeft = 0;
''', '''    feverActive = false;
    feverLeft = 0;
    payFrenzy();
'''),
 ('''  // ---------------------------------------------------------------- geodes
''', '''  /** The frenzy is over, or cut short: its whole total is paid at once. */
  function payFrenzy(): void {
    if (!frenzy) return;
    const { total, count } = frenzy.view();
    frenzy = null;
    const coins = Math.floor(total);
    const isBest = coins > state.records.bestFever;
    if (isBest) state.records.bestFever = coins;
    emit({ type: 'frenzy-end', total: coins, count, best: state.records.bestFever, isBest });
    payout(coins, 0, 'fever');
    save();
  }

  function frenzyHit(hit: FrenzyHit | null): void {
    if (hit) emit({ type: 'frenzy-hit', ...hit });
  }

  // ---------------------------------------------------------------- geodes
'''),
 ('''    return {
      id: nextGeodeId++,
      tier: def.tier,
''', '''    // some shells hide a rarer heart: they show the lower rarity until they break
    const plain = !mega && !isGolden && !trait && !inTutorial();
    const shown = plain ? disguise(rng, rarity) : null;
    const { pattern, bonus } = inTutorial()
      ? { pattern: 'plain' as const, bonus: 1 }
      : rollPattern(rng, def.tier, { seed, isMega: mega, isGolden, trait });
    return {
      id: nextGeodeId++,
      tier: def.tier,
'''),
 ('''      rarity,
      isTeaser: rarity !== 'COMMON',
      isGolden,
      isMega: mega,
''', '''      rarity: shown ?? rarity,
      hidden: shown ? rarity : null,
      isTeaser: (shown ?? rarity) !== 'COMMON',
      look: rollLook(seed, def.tier),
      pattern,
      patternBonus: bonus,
      isGolden,
      isMega: mega,
'''),
 ('''    crackGems = 0;
    unpaidGems = 0;
    chips = 0;
  }
''', '''    crackGems = 0;
    unpaidGems = 0;
    chips = 0;
    spots = [];
    spotBonus = 0;
  }
'''),
 ("    const crystalId = crystalFor(tier, geode.rarity, rng());\n    geode = {\n      ...geode,\n", "    const crystalId = crystalFor(tier, geode.hidden ?? geode.rarity, rng());\n    geode = {\n      ...geode,\n      look: rollLook(geode.seed, tier),\n"),
 ('''      streak++;
      missStreak = 0;
      return;
    }
''', '''      streak++;
      missStreak = 0;
      if (streak > state.records.bestStreak) {
        state.records.bestStreak = streak;
        streakIsBest = true;
      }
      const step = stepAt(streak);
      if (step > stepPaid) {
        stepPaid = step;
        grant(stepRewards(step), 'goal', (rewards) => ({ type: 'streak-step', step, streak, rewards }));
      }
      return;
    }
'''),
 ('''    } else {
      emit({ type: 'streak-lost', from: streak });
      streak = 0;
    }
''', '''    } else {
      const left = grade === 'GOOD' ? afterGood(streak) : 0;
      if (left > 0) {
        if (left < streak) emit({ type: 'streak-drop', from: streak, to: left });
        streak = left;
        return;
      }
      emit({ type: 'streak-lost', from: streak, best: state.records.bestStreak, isBest: streakIsBest });
      streak = stepPaid = 0;
      streakIsBest = false;
    }
'''),
 ('''      recover = B.HIT_RECOVER_TIME;
      payout(0, unpaidGems, 'crack');
''', '''      recover = B.HIT_RECOVER_TIME;
      if (geode.isMega) {
        spots = megaSpotsFor(geode, geode.hitsDone);
        if (spots.length > 0) emit({ type: 'mega-spots', spots: spots.length });
      }
      payout(0, unpaidGems, 'crack');
'''),
 ('''    const chipped = 1 + B.buddyBonus(state.chiselLevel, chips);
    const value = Math.max(1, B.niceCoins((sum / Math.max(1, hitGrades.length)) * chipped));
''', '''    const rarity = geode.hidden ?? geode.rarity; // what was really inside
    const find = rollFind(rng, crystal, grade);
    const chipped = 1 + B.buddyBonus(state.chiselLevel, chips);
    const radiant = !inTutorial() && rollRadiant(state, rng, crystal, rarity, hitGrades[0] ?? grade);
    const isNewRadiant = radiant && !(state.radiant[crystal.id]! > 0);
    const extra = findMult(find.quality) * geode.patternBonus * (1 + spotBonus) * (radiant ? RADIANT_PAY : 1);
    const value = Math.max(1, B.niceCoins((sum / Math.max(1, hitGrades.length)) * chipped * extra));
'''),
 ("    if (geode.rarity !== 'COMMON') bumpGoals('rare', 1);\n", "    if (rarity !== 'COMMON') bumpGoals('rare', 1);\n"),
 ('''    const result: CrackResult = {
      grade, tier, crystalId: crystal.id, rarity: geode.rarity, coins: value,''', '''    const best = state.records.bestSize[crystal.id] ?? 0;
    if (find.size > best) state.records.bestSize = { ...state.records.bestSize, [crystal.id]: find.size };
    if (radiant) state.radiant = { ...state.radiant, [crystal.id]: (state.radiant[crystal.id] ?? 0) + 1 };
    state.radiantDry = radiant ? 0 : state.radiantDry + 1;
    const burning = fever || feverActive;
    const found = {
      grade, tier, crystalId: crystal.id, rarity, coins: value,'''),
 ('''      radiant: false, isNewRadiant: false,
    };
    split = { t: 0, result, duration: fever || feverActive ? B.FEVER_SPLIT_TIME : B.SPLIT_TIME };
''', '''      radiant, isNewRadiant,
      look: geode.look, size: find.size, quality: find.quality, isBest: best > 0 && find.size > best,
      jumpedFrom: geode.hidden ? geode.rarity : null, patternBonus: geode.patternBonus,
    };
    const result: CrackResult = { ...found, showTime: showTime(found, burning) };
    split = { t: 0, result, duration: result.showTime };
'''),
 ("    emit({ type: 'split', result });\n", '''    emit({ type: 'split', result });
    if (radiant) emit({ type: 'radiant', crystalId: crystal.id, isNew: isNewRadiant, coins: value });
    if (isNewRadiant) payKeys('radiant');
'''),
 ("    if (B.offersRecut(geode.rarity) && !fever", "    if (B.offersRecut(rarity) && !fever"),
 ("    emit({ type: 'recut-result', success, coins });\n", '''    if (coins > state.records.bestRecut) state.records.bestRecut = coins;
    emit({ type: 'recut-result', success, coins, cut: 1, final: true });
'''),
 ('''    if (feverActive) {
      feverLeft -= dt;
      if (feverLeft <= 0) endFever();
    }
''', '''    if (frenzy) {
      // the frenzy keeps its own clock, and the waiting rock holds still behind it
      frenzy.update(dt);
      feverLeft = frenzy.view().timeLeft;
      if (frenzy.done()) endFever();
      return;
    }
    if (feverActive) {
      feverLeft -= dt;
      if (feverLeft <= 0) endFever();
    }
    if (spots.length > 0) {
      for (const s of spots) s.timeLeft = Math.max(0, s.timeLeft - dt);
      if (spots.every((s) => s.hit || s.timeLeft <= 0)) spots = [];
    }
'''),
 ("    play += dt;\n    phaseTime += dt;\n", '''    play += dt;
    phaseTime += dt;
    // the mole keeps clear of anything that must not be interrupted
    mole.update(dt, play - lastTapAt < 10 && !feverActive && !offer && !dial && !inTutorial() && !geode.isMega && geode.trait !== 'volatile');
'''),
 ("    claimSecret: (id) => op(() => {\n", '''    claimCritter: () => op(() => {
      const prize = mole.claim();
      if (!prize) return;
      state.critter = { caught: state.critter.caught + 1, lastAt: now() };
      const [paid] = grant([prize], 'critter', () => ({ type: 'critter', prize }));
      if (paid) save();
    }),
    radiantInfo: () => radiantInfo(state),

    claimSecret: (id) => op(() => {
'''),
 ("        B.needleSpeed(geode.tier) *\n", "        needleSpeedFor(geode.tier, stepAt(streak)) *\n"),
 ('''    if (pauses.size > 0) return;
    switch (mode) {
''', '''    if (pauses.size > 0) return;
    lastTapAt = play;
    if (frenzy) return frenzyHit(frenzy.tap());
    switch (mode) {
'''),
 ('''  function spend(cost: number): boolean {
''', '''  function tapAt(u: number, v: number): void {
    if (pauses.size > 0) return;
    lastTapAt = play;
    if (frenzy) return frenzyHit(frenzy.tapAt(u, v));
    const spot = spotUnder(spots, u, v);
    if (!spot) return tap();
    spot.hit = true;
    spotBonus += MEGA_SPOT_BONUS;
    emit({ type: 'mega-spot', index: spot.index, bonus: spotBonus });
  }

  function spend(cost: number): boolean {
'''),
 ("    missStreak = 0;\n    guardReadyAt = 0;\n", "    stepPaid = 0;\n    streakIsBest = false;\n    missStreak = 0;\n    guardReadyAt = 0;\n"),
 ('''    onHidden: () => op(() => {
''', '''    onHidden: () => op(() => {
      if (frenzy) endFever(); // paid now: a closed tab must not lose it
'''),
 ("    flush: () => op(() => {\n", "    flush: () => op(() => {\n      if (frenzy) endFever();\n"),
 ("    needle: () => view.needle,\n", "    needle: () => view.needle,\n    aim: () => zones.center,\n"),
 ("const PLAIN = { isMega: false, isGolden: false, hitsNeeded: 1, trait: null, twinCrystalId: null } as const;", '''const PLAIN = {
  isMega: false, isGolden: false, hitsNeeded: 1, trait: null, twinCrystalId: null, hidden: null, pattern: 'plain', patternBonus: 1,
} as const;'''),
]))
p, s = out[-1]
m = re.search(r"\n    tap: \(\) => op\(tap\),\n", s) or re.search(r"\n    tap[:(][^\n]*\n", s)
if not m: problems.append('engine tap export')
else: s = s.replace(m.group(0), m.group(0) + "    tapAt: (u, v) => op(() => tapAt(u, v)),\n    recutBank: () => {},\n", 1)
out[-1] = (p, s)

# ------------------------------------------------------------------ main and renderer
out.append(edit('src/main.ts', [
 ("    if (secret) engine.claimSecret(secret);\n", "    if (secret === 'critter') engine.claimCritter();\n    else if (secret && secret !== 'block') engine.claimSecret(secret);\n"),
 ("    else engine.tap();\n", '''    else if (!secret) {
      const at = renderer.toRock(ev.clientX - rect.left, ev.clientY - rect.top);
      engine.tapAt(at.u, at.v);
    }
'''),
]))
out.append(edit('src/render/renderer.ts', [
 ("    onPickup(fn) {\n", '''    toRock: (x, y) => ({ u: (x - stage.geode.x) / stage.geode.r, v: (y - stage.geode.y) / stage.geode.r }),

    onPickup(fn) {
'''),
 ("      vfx.update(step, dt);\n", "      vfx.update(step, dt);\n      for (const l of layers) l.update?.(step, view, stage);\n"),
 ("    handle(e, view) {\n      current = view;\n", "    handle(e, view) {\n      current = view;\n      for (const l of layers) l.handle?.(e, view, stage);\n"),
 ("      vfx.drawParticles(ctx);\n", "      vfx.drawParticles(ctx);\n      for (const l of layers) l.drawFront?.(ctx, view, stage, layout);\n"),
 ("      // front-most buddy first\n", '''      for (const l of layers) {
        const taken = l.pointer?.(x, y, view, stage);
        if (taken) return taken;
      }
      // front-most buddy first
'''),
 ("    pointer(x, y, view): SecretId | null {\n", "    pointer(x, y, view): SecretId | 'critter' | 'block' | null {\n"),
 ("      vfx.drawRays(ctx);\n", "      for (const l of layers) l.drawBack?.(ctx, view, stage, layout);\n      vfx.drawRays(ctx);\n"),
]))
p, s = out[-1]
# the rock, the hammer and the meter step aside while a layer holds the stage
try:
    a = s.index("      // geode: wiggles with the idle twirl"); b = s.index("      // instruments stay steady\n")
    block = s[a:b]
    block = "      const taken = stageTaken(view);\n      if (!taken) {\n" + ''.join(('  ' + l if l.strip() else l) for l in block.splitlines(True)) + "      }\n\n"
    s = s[:a] + block + s[b:]
    s = s.replace("      else if (!view.recutOffer) {\n        drawTimingBar(", "      else if (!view.recutOffer && !taken) {\n        drawTimingBar(")
    i = s.index("\nimport ")
    last = [m for m in re.finditer(r"^import .*?;\n", s, re.M | re.S)]
    j = last[-1].end()
    s = s[:j] + "import { layers, stageTaken } from './layers';\nimport './fxFrenzy';\nimport './fxMega';\nimport './fxStreak';\nimport './fxRecut';\nimport './fxRadiant';\nimport './fxTrophy';\nimport './fxMole';\n" + s[j:]
except ValueError as e: problems.append(f'renderer block: {e}')
out[-1] = (p, s)

if problems:
    print('\n'.join(problems)); 
    if '--force' not in sys.argv: sys.exit(1)
for p, s in out: wr(p, s)
for p, s in wr_list.items(): wr(p, s)
print('laid', len(out), 'edits and', len(wr_list), 'new files')
