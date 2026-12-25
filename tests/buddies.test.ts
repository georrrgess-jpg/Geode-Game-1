import { describe, expect, it } from 'vitest';
import * as B from '../src/game/balance';
import { createFives, FIVE_EVERY, FIVE_TIME, FIVE_WAIT, FRIEND_GEMS, FRIEND_STEPS } from '../src/game/buddies';
import { crack, setup, type Harness } from './harness';

describe('the raised hand', () => {
  it('goes up after a Perfect or a Jackpot, and not for less', () => {
    for (const grade of ['PERFECT', 'JACKPOT'] as const) expect(createFives().blow(grade, 0)).toBe(true);
    for (const grade of ['GOOD', 'MISS'] as const) expect(createFives().blow(grade, 0)).toBe(false);
  });

  it('asks at most once in four cracks', () => {
    const fives = createFives();
    const asked = Array.from({ length: 13 }, (_, i) => fives.blow('PERFECT', i));
    expect(asked.flatMap((up, i) => (up ? [i] : []))).toEqual([0, FIVE_EVERY, FIVE_EVERY * 2, FIVE_EVERY * 3]);
  });

  it('can be met once, and only while it is up', () => {
    const fives = createFives();
    expect(fives.claim()).toBe(false);
    fives.blow('PERFECT', 0);
    fives.update(FIVE_WAIT + FIVE_TIME * 0.5);
    expect(fives.claim()).toBe(true);
    expect(fives.claim()).toBe(false);
    fives.blow('PERFECT', FIVE_EVERY);
    fives.update(FIVE_WAIT + FIVE_TIME + 1);
    expect(fives.claim()).toBe(false);
  });
});

describe('a high five in play', () => {
  const nextRock = (h: Harness): void => {
    const spawns = h.of('spawn').length;
    h.until(() => h.of('spawn').length > spawns, 5);
  };

  it('puts one extra chip on the next rock and leaves the ordinary ones alone', () => {
    const met = setup({ chiselLevel: 1 });
    const missed = setup({ chiselLevel: 1 });
    for (const h of [met, missed]) crack(h);
    expect(met.engine.highFive()).toBe(true);
    expect(met.engine.highFive()).toBe(false);
    for (const h of [met, missed]) {
      nextRock(h);
      h.step(B.SPAWN_TIME + 0.1);
    }
    expect([met.engine.view().buddyChips, missed.engine.view().buddyChips]).toEqual([1, 0]);
    // the clock of the ordinary chips runs on as if nothing had happened
    expect(met.engine.view().chiselProgress).toBeCloseTo(missed.engine.view().chiselProgress, 5);
    for (const h of [met, missed]) h.step(B.chiselInterval(1) * 6);
    expect([met.engine.view().buddyChips, missed.engine.view().buddyChips]).toEqual([3, 3]);
  });

  it('is only offered with a buddy, after the lessons', () => {
    for (const save of [{ chiselLevel: 0 }, { chiselLevel: 1, tutorial: 0 }]) {
      const h = setup(save);
      crack(h);
      expect(h.of('five-up')).toHaveLength(0);
      expect(h.engine.highFive()).toBe(false);
      expect(h.engine.state().highFives).toBe(0);
    }
  });

  it('pays two gems for every tenth and says so', () => {
    const h = setup({ chiselLevel: 1, highFives: FRIEND_STEPS - 2 });
    const meet = (): number => {
      const offers = h.of('five-up').length;
      for (let i = 0; i <= FIVE_EVERY + 1 && h.of('five-up').length === offers; i++) crack(h, 'PERFECT');
      const before = h.engine.state().gems;
      expect(h.engine.highFive()).toBe(true);
      return h.engine.state().gems - before;
    };
    expect([meet(), meet(), meet()]).toEqual([0, FRIEND_GEMS, 0]);
    expect(h.of('high-five').map((e) => [e.count, e.gems])).toEqual([[9, 0], [10, FRIEND_GEMS], [11, 0]]);
    expect(h.stored().highFives).toBe(FRIEND_STEPS + 1);
  });

  it('draws nothing from the dice: a player who ignores him sees the very same game', () => {
    let drawn = 0;
    const h = setup({ chiselLevel: 1 });
    crack(h);
    Object.defineProperty(h, 'rng', { get: () => (drawn++, 0.99) });
    h.engine.highFive();
    expect(drawn).toBe(0);
  });

  it('loads an old save, which knows nothing of it, with none', () => {
    const old = setup({ chiselLevel: 7, highFives: undefined });
    expect(old.engine.state()).toMatchObject({ chiselLevel: 7, highFives: 0 });
  });
});
