/** The Gold Fever frenzy, the streak ladder and the weak spots of a Mega rock. */
import { describe, expect, it } from 'vitest';
import * as B from '../src/game/balance';
import { createFrenzy, FULL_PAY_ROCKS, TOTAL_TIME, type Frenzy } from '../src/game/frenzy';
import { MEGA_SPOT_BONUS, megaSpotsFor } from '../src/game/megaSpots';
import { afterGood, stepAt, stepRewards, STREAK_STEPS, streakNext } from '../src/game/streak';
import type { ActiveGeode } from '../src/shared/types';
import { COMMON, crack, setup, strike, type Harness } from './harness';

const WORTH = 1000;
const dice = (seed: number) => (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;

function frenzy(duration = B.FEVER_DURATION, seed = 99): Frenzy {
  return createFrenzy({ rng: dice(seed), duration, worth: WORTH, best: 0, tier: 1 });
}

/** Break `rocks` small ones as fast as they come, then tap the giant `taps` times. In Perfect cracks. */
function play(rocks: number, taps: number, seed = 99, duration = B.FEVER_DURATION): { pay: number; count: number } {
  const f = frenzy(duration, seed);
  let left = taps;
  let wait = 0;
  for (let t = 0; !f.done(); t += 1 / 60) {
    expect(t).toBeLessThan(duration + 6);
    f.update(1 / 60);
    const v = f.view();
    if (v.phase === 'rush' && v.count < rocks) f.tap();
    if (v.phase === 'giant' && left > 0 && (wait -= 1 / 60) <= 0) {
      if (f.tap()) left--;
      wait = 0.09;
    }
  }
  return { pay: f.view().total / WORTH, count: f.view().count };
}

const mean = (n: number, of: (seed: number) => number): number =>
  Array.from({ length: n }, (_, i) => of(i * 71 + 5)).reduce((a, b) => a + b, 0) / n;

describe('what a frenzy pays', () => {
  it('about 6 Perfect cracks for an average one, less for a slow hand, never more than 12', () => {
    expect(mean(40, (s) => play(22, 8, s).pay)).toBeCloseTo(5.8, 0);
    const slow = mean(40, (s) => play(10, 4, s).pay);
    expect(slow).toBeGreaterThan(2);
    expect(slow).toBeLessThan(3.5);
    const superb = mean(40, (s) => play(35, 18, s).pay);
    expect(superb).toBeGreaterThan(7.5);
    expect(superb).toBeLessThanOrEqual(12);
    expect(play(500, 100).pay).toBeLessThanOrEqual(12);
  });

  it('grows with the length of the fever', () => {
    const long = play(500, 100, 7, B.FEVER_DURATION + 4).pay;
    expect(long).toBeGreaterThan(12);
    expect(long).toBeLessThanOrEqual((12 * (B.FEVER_DURATION + 4)) / B.FEVER_DURATION);
    expect(FULL_PAY_ROCKS).toBeGreaterThan(22);
  });

  it('hits the rock under the finger, and the front-most one for a tap elsewhere', () => {
    const f = frenzy();
    for (let i = 0; i < 60; i++) f.update(1 / 60);
    const left = f.view().rocks.find((r) => r.u < -0.8)!;
    const { id } = left; // the rock is used again as soon as it breaks
    expect(f.tapAt(left.u, left.v)!.id).toBe(id);
    const front = f.tapAt(5, -5)!;
    expect(front).not.toBeNull();
    expect(f.view().rocks).toHaveLength(5);
  });
});

describe('a frenzy in the game', () => {
  const start = (save = {}): Harness => {
    const h = setup({ feverCharge: B.FEVER_EVERY, ...save });
    h.until(() => h.engine.view().frenzy !== null, 3);
    return h;
  };

  it('ends cleanly without a tap and gives the waiting rock back', () => {
    const h = start();
    const { geode } = h.engine.view();
    h.until(() => !h.engine.view().feverActive, B.FEVER_DURATION + TOTAL_TIME + 2);
    expect(h.of('frenzy-end')).toMatchObject([{ total: 0, count: 0, isBest: false }]);
    expect(h.engine.view().geode).toMatchObject({ id: geode.id, seed: geode.seed, hitsDone: 0 });
    expect(h.engine.state().coins).toBe(0);
    h.step(2.5);
    strike(h);
  });

  it('pays its total once, keeps the best, and does not take the last taps for blows', () => {
    const h = start();
    for (let t = 0; h.engine.view().feverActive; t++) {
      expect(t).toBeLessThan(400);
      h.engine.tap();
      h.step(0.1);
    }
    const end = h.of('frenzy-end')[0]!;
    expect(end.total).toBeGreaterThan(0);
    expect(h.of('payout').filter((p) => p.source === 'fever')).toMatchObject([{ coins: end.total }]);
    expect(h.stored().records.bestFever).toBe(end.total);
    for (let i = 0; i < 10; i++) {
      h.engine.tap();
      h.step(0.1);
    }
    expect(h.of('swing')).toHaveLength(0);
  });

  it('is paid when the page is closed in the middle of it', () => {
    const h = start();
    for (let i = 0; i < 20; i++) {
      h.engine.tap();
      h.step(0.1);
    }
    h.engine.onHidden();
    const { total } = h.engine.view().frenzy!; // it waits for a return (away.test.ts)
    expect(total).toBeGreaterThan(0);
    expect(h.stored().coins).toBe(total);
    h.reload();
    expect(h.engine.view().frenzy).toBeNull();
    expect(h.engine.state().coins).toBe(total);
  });
});

describe('the streak ladder', () => {
  it('drops a step for a Good and always shows the next prize', () => {
    expect([0, 3, 5, 7, 10, 17, 50, 63].map(afterGood)).toEqual([0, 0, 0, 5, 5, 15, 30, 50]);
    expect(STREAK_STEPS.map((_, i) => stepRewards(i + 1).length)).toEqual([1, 1, 0, 1, 1, 0]);
    expect(streakNext(12)).toEqual({ at: 15, label: 'Sure Rare' });
    expect(streakNext(50)).toBeNull();
    expect(stepAt(49)).toBe(5);
  });

  it('pays each prize once per climb, and keeps its word about the next rock', () => {
    const h = setup({}, COMMON);
    const climb = (n: number): void => {
      while (h.engine.view().streak < n) crack(h, 'PERFECT');
    };
    climb(7);
    crack(h, 'GOOD');
    expect(h.engine.view().streak).toBe(5);
    expect(h.of('streak-drop')).toMatchObject([{ from: 7, to: 5 }]);
    climb(15);
    expect(h.of('streak-step').map((e) => e.step)).toEqual([1, 2, 3]);
    h.until(() => h.engine.view().phase !== 'SPLITTING', 6);
    expect(h.engine.view().geode.rarity).toBe('RARE');
    crack(h, 'MISS');
    expect(h.engine.view().streak).toBe(0);
    expect(h.of('streak-lost')).toMatchObject([{ from: 15, isBest: true }]);
    climb(5);
    expect(h.of('streak-step').map((e) => e.step)).toEqual([1, 2, 3, 1]);
  }, 60_000);
});

describe('the weak spots of a Mega rock', () => {
  it('open apart from each other: two, then three', () => {
    for (let seed = 0; seed < 40; seed++) {
      for (const hit of [1, 2]) {
        const spots = megaSpotsFor({ isMega: true, hitsNeeded: 3, seed } as ActiveGeode, hit);
        expect(spots).toHaveLength(hit + 1);
        for (const a of spots) {
          expect(Math.hypot(a.u, a.v)).toBeLessThan(0.8);
          for (const b of spots) if (a !== b) expect(Math.hypot(a.u - b.u, a.v - b.v)).toBeGreaterThanOrEqual(0.5);
        }
      }
    }
    expect(megaSpotsFor({ isMega: false, hitsNeeded: 2, seed: 1 } as ActiveGeode, 1)).toHaveLength(0);
  });

  it('hold the needle, add 15% each, and cost nothing when missed', () => {
    const pay = (tapped: boolean): number => {
      const h = setup({ rockCount: B.MEGA_EVERY - 1 });
      for (let hit = 1; hit < B.MEGA_HITS; hit++) {
        strike(h);
        h.until(() => h.engine.view().megaSpots !== null, 1);
        const at = h.engine.view().needle;
        h.step(0.3);
        expect(h.engine.view().needle).toBe(at);
        if (tapped) for (const s of [...h.engine.view().megaSpots!]) h.engine.tapAt(s.u, s.v);
        h.until(() => h.engine.view().megaSpots === null, 2);
      }
      if (tapped) expect(h.of('mega-spot').at(-1)!.bonus).toBeCloseTo(5 * MEGA_SPOT_BONUS);
      strike(h);
      h.until(() => h.of('split').length === 1, 2);
      return h.of('split')[0]!.result.coins;
    };
    expect(pay(true) / pay(false)).toBeCloseTo(1 + 5 * MEGA_SPOT_BONUS, 1);
  });
});
