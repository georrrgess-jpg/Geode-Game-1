/** The patterns of the timing meter and the three cuts of the Re-cut wheel. */
import { describe, expect, it } from 'vitest';
import * as B from '../src/game/balance';
import {
  applyPattern, DRIFT_PLACE, DRIFT_SHARE, needleSpeedFor, OFFSET_SHARE, PATTERN_AFTER_CRACKS, PATTERN_SHOW, rollPattern, SHRINK_SHARE,
} from '../src/game/pattern';
import type { NeedlePattern, RenderView, Zones } from '../src/shared/types';
import { crack, FINE, isReady, setup, strike, type Harness } from './harness';

const base = (): Zones => B.zonesFor({ hammerLevel: 10, hammer: 'standard', fever: false, missStreak: 0 });
const rock = (pattern: NeedlePattern, seed = 5) =>
  ({ pattern, seed, hitsDone: pattern === 'shrink' ? 2 : 0, hitsNeeded: pattern === 'shrink' ? 3 : 1 });
const at = (pattern: NeedlePattern, age = 0, seed = 5): Zones => applyPattern(base(), rock(pattern, seed), age);
const plainRock = (seed: number) => ({ seed, isMega: false, isGolden: false, trait: null });
const seeds = Array.from({ length: 6000 }, (_, i) => Math.imul(i + 1, 0x9e3779b1) >>> 0);

describe('grades on every pattern', () => {
  const E = 1e-6;
  const cases: Array<[NeedlePattern, number]> = [['plain', 0], ['offset', 0], ['twin', 0], ['drift', 1], ['drift', 2.6], ['shrink', 0], ['shrink', 5]];
  it.each(cases)('%s at %f s: centre, each edge, just outside', (pattern, age) => {
    const z = at(pattern, age);
    const greens = z.second ? [z.center, z.second.center] : [z.center];
    for (const c of greens) {
      expect(B.gradeForNeedle(c, z)).toBe('JACKPOT');
      for (const side of [-1, 1]) {
        expect(B.gradeForNeedle(c + side * (z.jackpotHalf + E), z)).toBe('PERFECT');
        expect(B.gradeForNeedle(c + side * (z.perfectHalf - E), z)).toBe('PERFECT');
        expect(B.gradeForNeedle(c + side * (z.perfectHalf + E), z)).toBe('GOOD');
      }
    }
    expect(B.gradeForNeedle(Math.max(...greens) + z.goodHalf + E, z)).toBe('MISS');
  });

  it('moves the green without narrowing what was bought', () => {
    const plain = base();
    for (const p of ['offset', 'drift'] as const) expect(at(p, 1)).toMatchObject({ jackpotHalf: plain.jackpotHalf, perfectHalf: plain.perfectHalf, goodHalf: plain.goodHalf });
    expect(at('twin').perfectHalf).toBeCloseTo(plain.perfectHalf * 0.6);
    expect(at('shrink', 1).perfectHalf).toBeCloseTo(plain.perfectHalf * 0.85);
    expect(at('shrink', 9).perfectHalf).toBeCloseTo(plain.perfectHalf * 0.7);
  });

  it('keeps an offset green clearly off centre and on the meter', () => {
    for (const seed of seeds.slice(0, 400)) {
      const c = at('offset', 0, seed).center;
      expect(Math.abs(c - 0.5)).toBeGreaterThanOrEqual(0.119);
      expect(c).toBeGreaterThanOrEqual(0.28);
      expect(c).toBeLessThanOrEqual(0.72);
    }
  });

  it('leaves a miss between the twins, even with the widest greens', () => {
    const z = applyPattern(B.zonesFor({ hammerLevel: 99, hammer: 'cosmic', fever: true, missStreak: 3, steady: 9 }), rock('twin'), 0);
    expect(B.gradeForNeedle(0.5, z)).toBe('MISS');
  });

  it('runs the needle 3% faster per streak step', () => {
    expect(needleSpeedFor(3, 0)).toBe(B.needleSpeed(3));
    expect(needleSpeedFor(3, 4)).toBeCloseTo(B.needleSpeed(3) * 1.12);
  });
});

describe('which rocks have a pattern', () => {
  it('is settled by the seed', () => {
    for (const seed of seeds.slice(0, 200)) expect(rollPattern(6, plainRock(seed))).toEqual(rollPattern(6, plainRock(seed)));
  });

  it('keeps the first place plain, whatever the rock', () => {
    for (const seed of seeds.slice(0, 500)) {
      for (const special of [{}, { isMega: true }, { trait: 'twin' as const }]) {
        expect(rollPattern(1, { ...plainRock(seed), ...special }).pattern).toBe('plain');
      }
    }
  });

  it('meets the stated shares, drifting only from place five', () => {
    const share = (tier: number, p: NeedlePattern): number =>
      seeds.filter((seed) => rollPattern(tier, plainRock(seed)).pattern === p).length / seeds.length;
    expect(share(2, 'offset')).toBeCloseTo(OFFSET_SHARE, 1);
    expect(share(DRIFT_PLACE - 1, 'drift')).toBe(0);
    expect(share(DRIFT_PLACE, 'drift')).toBeCloseTo(DRIFT_SHARE, 1);
    expect(rollPattern(5, { ...plainRock(1), trait: 'twin' })).toEqual({ pattern: 'twin', bonus: 1.5 });
    const megas = seeds.map((seed) => rollPattern(2, { ...plainRock(seed), isMega: true }));
    expect(megas.filter((m) => m.pattern === 'shrink').length / megas.length).toBeCloseTo(SHRINK_SHARE, 1);
    expect(megas.every((m) => m.bonus === (m.pattern === 'shrink' ? 2 : 1))).toBe(true);
  });

  const places = { unlockedTier: 5, selectedTier: 5 };
  /** A rock at place five whose rolls all come out as `r`, picked so that it has this pattern and is an ordinary one. */
  const rollFor = (pattern: NeedlePattern): number => {
    for (let r = 0.4; r < 0.9; r += 0.0007) {
      if (rollPattern(5, plainRock(Math.floor(r * 0x1_0000_0000) >>> 0)).pattern === pattern) return r;
    }
    throw new Error('no such rock');
  };
  const landed = (pattern: NeedlePattern): Harness => {
    const h = setup({ ...places, totalCracks: 50 }, rollFor(pattern));
    crack(h, 'GOOD');
    const id = h.engine.view().geode.id;
    h.until(() => h.engine.view().geode.id !== id, 4, FINE);
    expect(h.engine.view().geode.pattern).toBe(pattern);
    return h;
  };

  it('is plain for the first twenty cracks of a save', () => {
    const h = setup({ ...places, totalCracks: 0 });
    h.rng = rollFor('offset');
    for (let i = 0; i < PATTERN_AFTER_CRACKS; i++) {
      expect(h.engine.view().geode.pattern).toBe('plain');
      crack(h, 'GOOD');
    }
  });

  it('shows the green before the needle sets off, and ignores a tap until then', () => {
    const h = landed('offset');
    const start = h.engine.view().needle;
    const swings = h.of('swing').length;
    h.step(PATTERN_SHOW - 0.1);
    h.engine.tap();
    expect(h.engine.view().needle).toBe(start);
    expect(h.of('swing')).toHaveLength(swings);
    h.step(0.3);
    expect(h.engine.view().needle).not.toBe(start);
  });

  it('holds a drifting green still from the tap to the blow', () => {
    const h = landed('drift');
    h.step(0.8);
    const before = h.engine.view().zones.center;
    h.step(0.1);
    expect(h.engine.view().zones.center).not.toBe(before);
    h.engine.tap();
    const held = h.engine.view().zones.center;
    h.step(0.1);
    expect(h.engine.view().zones.center).toBe(held);
  });

  it('narrows the last blow of a Mega, which alone pays double', () => {
    const h = setup({ ...places, totalCracks: 50, rockCount: B.MEGA_EVERY - 2 });
    h.rng = seeds.map((s) => s / 0x1_0000_0000)
      .find((r) => r > 0.4 && rollPattern(5, { ...plainRock(Math.floor(r * 0x1_0000_0000)), isMega: true }).pattern === 'shrink')!;
    crack(h, 'GOOD');
    h.until(() => h.engine.view().geode.isMega && isReady(h.engine.view()), 4);
    const wide = h.engine.view().zones.perfectHalf;
    strike(h, 'GOOD');
    strike(h, 'GOOD');
    h.step(B.HIT_RECOVER_TIME + 5); // the needle waits while weak spots are open
    expect(h.engine.view().zones.perfectHalf).toBeCloseTo(wide * 0.7);
    expect(h.engine.view().geode).toMatchObject({ pattern: 'shrink', patternBonus: 2 });
  });
});

describe('the three cuts', () => {
  const TURN = Math.PI * 2;
  const offer = (): { h: Harness; value: number } => {
    const h = setup({ freeCut: false }, 0.01); // the free first miss of a save is tested in engine.test.ts
    crack(h, 'GOOD');
    h.until(() => h.of('recut-offer').length === 1, 2);
    return { h, value: h.of('recut-offer')[0]!.value };
  };
  const past = (v: RenderView): number => (((v.recut!.angle - v.recut!.windowStart) % TURN) + TURN) % TURN;
  const cut = (h: Harness, win: boolean): void => {
    const n = h.of('recut-result').length;
    h.engine.startRecut();
    h.step(0.25);
    h.until(() => {
      const v = h.engine.view();
      const inside = past(v) > v.recut!.windowSize * 0.2 && past(v) < v.recut!.windowSize * 0.8;
      if (win ? inside : past(v) > v.recut!.windowSize + 0.4 && past(v) < TURN - 0.4) h.engine.tap();
      return h.of('recut-result').length > n;
    }, 8, FINE);
  };
  const again = (h: Harness): void => void h.until(() => h.engine.view().recutOffer !== null, 2);

  it('pays exactly what the buttons say, cut by cut', () => {
    const { h, value } = offer();
    const stated = [2.5, 4, 6.4].map((m) => B.niceCoins(value * m));
    for (let i = 0; i < 3; i++) {
      expect(h.engine.view().recutStage).toMatchObject({ cut: i + 1, win: stated[i], lose: B.recutLeft(value), canBank: i > 0, made: i });
      cut(h, true);
      expect(h.of('recut-result').at(-1)).toMatchObject({ success: true, coins: stated[i], cut: i + 1, final: i === 2 });
      if (i < 2) {
        expect(h.engine.state().coins).toBe(0);
        again(h);
        expect(h.of('recut-again').at(-1)).toMatchObject({ cut: i + 2, win: stated[i + 1], lose: B.recutLeft(value) });
      }
    }
    expect(h.engine.state().coins).toBe(stated[2]);
    expect(h.engine.state().records.bestRecut).toBe(stated[2]);
    h.step(B.RECUT_RESULT_TIME + 0.2);
    expect(h.engine.view()).toMatchObject({ phase: 'IDLE', recutStage: null });
  });

  it.each([0, 1, 2])('leaves half the first value after a miss on top of %i clean cuts', (wins) => {
    const { h, value } = offer();
    for (let i = 0; i < wins; i++) {
      cut(h, true);
      again(h);
    }
    cut(h, false);
    expect(h.engine.state().coins).toBe(B.recutLeft(value));
    expect(h.engine.state().coins).toBeGreaterThanOrEqual(Math.floor(value / 2));
    expect(h.engine.state().records.bestRecut).toBe(0);
    h.step(B.RECUT_RESULT_TIME + 0.2);
    expect(h.engine.state().coins).toBe(B.recutLeft(value));
    expect(h.engine.view().phase).toBe('IDLE');
  });

  it('banks on the button, once, and shows the find off before the next rock', () => {
    const { h, value } = offer();
    cut(h, true);
    again(h);
    h.engine.recutBank();
    h.engine.recutBank();
    const won = B.niceCoins(value * 2.5);
    expect(h.engine.state().coins).toBe(won);
    expect(h.of('payout').at(-1)).toMatchObject({ coins: won, source: 'recut' });
    expect(h.engine.view().recutStage).toMatchObject({ banked: true, canBank: false });
    h.step(B.RECUT_BANK_TIME + 0.1);
    expect(h.engine.view().phase).toBe('IDLE');
    expect(h.engine.state().coins).toBe(won);
  });

  it('banks by itself when the bar runs out, and tapping cannot choose', () => {
    const { h, value } = offer();
    cut(h, true);
    again(h);
    for (let i = 0; i < 6; i++) {
      h.engine.tap();
      h.step(0.5);
    }
    expect(h.engine.view().recutOffer).not.toBeNull();
    expect(h.engine.state().coins).toBe(0);
    h.step(B.RECUT_OFFER_SECONDS);
    expect(h.engine.state().coins).toBe(B.niceCoins(value * 2.5));
  });

  it('keeps a win in hand when the page is hidden or the dial is ignored', () => {
    const { h, value } = offer();
    cut(h, true);
    again(h);
    h.engine.startRecut();
    h.step(B.RECUT_TIMEOUT + 0.2);
    expect(h.engine.state().coins).toBe(B.niceCoins(value * 2.5));
    expect(h.engine.view().phase).toBe('IDLE');
  });

  it('makes each further cut harder', () => {
    const { h } = offer();
    h.engine.startRecut();
    h.step(0.02);
    expect(h.engine.view().recut!.windowSize).toBeCloseTo(B.RECUT_WINDOW);
    expect(B.RECUT_STEPS.map((s) => s.window)).toEqual([1, 0.8, 0.64]);
    expect(B.RECUT_STEPS.map((s) => s.speed)).toEqual([1, 1.1, 1.3]);
  });
});
