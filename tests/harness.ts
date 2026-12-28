/**
 * Test harness for the engine: an in-memory save, a fixed random value and a settable wall clock.
 * rng 0.99 rolls a COMMON crystal; rng 0.01 an EPIC one (golden too from the 8th rock on).
 */
import * as B from '../src/game/balance';
import { createEngine } from '../src/game/engine';
import { SAVE_KEY, createStorage, defaultSave } from '../src/save/storage';
import type { Engine, GameEvent, HitGrade, RenderView, SaveState } from '../src/shared/types';

export const T0 = 1_750_000_000_000;
export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
export const COMMON = 0.99;
export const EPIC = 0.01;
export const FINE = 1 / 240; // small enough not to step over the jackpot core

export type Of<T extends GameEvent['type']> = Extract<GameEvent, { type: T }>;

export interface Harness {
  engine: Engine;
  events: GameEvent[];
  rng: number;
  clock: number;
  of<T extends GameEvent['type']>(type: T): Array<Of<T>>;
  stored(): SaveState;
  step(seconds: number, dt?: number): void;
  until(done: () => boolean, maxSeconds?: number, dt?: number): void;
  /** Throw the engine away and start another on the same storage, as a page reload would. */
  reload(): void;
}

/**
 * A player who has finished the tutorial and met the first gem rock, unless `save` says otherwise. Two games with the
 * same `data` are two tabs of one browser: the second begins from what the first has written.
 */
export function setup(save: Partial<SaveState> = {}, rng: number = COMMON, start = true, data = new Map<string, string>()): Harness {
  const base = { ...defaultSave(T0), tutorial: B.TUTORIAL_DONE, tips: [B.STUDDED_INTRO_DONE] };
  if (!data.has(SAVE_KEY)) data.set(SAVE_KEY, JSON.stringify({ ...base, ...save }));
  const storage = createStorage({
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  });
  const events: GameEvent[] = [];
  const h = {
    events,
    rng,
    clock: T0,
    of: <T extends GameEvent['type']>(type: T) => events.filter((e): e is Of<T> => e.type === type),
    stored: () => storage.load(),
    step(seconds: number, dt = 1 / 60) {
      for (let t = 0; t < seconds; t += dt) h.engine.update(dt);
    },
    until(done: () => boolean, maxSeconds = 20, dt = 1 / 60) {
      for (let t = 0; !done(); t += dt) {
        if (t > maxSeconds) throw new Error(`condition not reached within ${maxSeconds}s (phase ${h.engine.view().phase})`);
        h.engine.update(dt);
      }
    },
    reload() {
      h.engine = createEngine({ storage, rng: () => h.rng, now: () => h.clock });
      h.engine.on((e) => events.push(e));
      if (start) h.engine.update(1 / 60);
    },
  } as Harness;
  h.reload();
  return h;
}

export const isReady = (v: RenderView): boolean =>
  (v.phase === 'IDLE' || v.phase === 'FEVER') &&
  !v.swing && !v.split && !v.recutOffer &&
  v.time - v.geode.spawnedAt >= B.SPAWN_TIME &&
  v.geode.hitsDone < v.geode.hitsNeeded;

function needleFits(v: RenderView, grade: HitGrade): boolean {
  const d = Math.abs(v.needle - v.zones.center);
  const z = v.zones;
  if (grade === 'JACKPOT') return d <= z.jackpotHalf * 0.8;
  if (grade === 'PERFECT') return d > z.jackpotHalf * 1.2 && d <= z.perfectHalf * 0.85;
  if (grade === 'GOOD') return d > z.perfectHalf * 1.15 && d <= z.goodHalf * 0.85;
  return d > z.goodHalf * 1.1;
}

/** Waits for a ready geode and the right needle position, swings once and waits for the impact. */
export function strike(h: Harness, grade: HitGrade = 'PERFECT'): Of<'impact'> {
  const swings = h.of('swing').length;
  const impacts = h.of('impact').length;
  h.until(() => {
    const v = h.engine.view();
    if (isReady(v) && needleFits(v, grade)) h.engine.tap();
    return h.of('swing').length > swings;
  }, 30, FINE);
  h.until(() => h.of('impact').length > impacts, 2);
  return h.of('impact')[impacts]!;
}

/** Strikes until the current geode splits, then returns the split. */
export function crack(h: Harness, grade: HitGrade = 'PERFECT'): Of<'split'> {
  const splits = h.of('split').length;
  for (let i = 0; i < B.MEGA_HITS && h.of('split').length === splits; i++) strike(h, grade);
  h.until(() => h.of('split').length > splits, 2);
  return h.of('split')[splits]!;
}

export const lastPayout = (h: Harness): Of<'payout'> => h.of('payout').at(-1)!;
