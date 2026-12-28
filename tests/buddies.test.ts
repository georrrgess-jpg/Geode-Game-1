import { describe, expect, it } from 'vitest';
import { buddyModule, castIds } from '../src/buddy/cast';
import { extentOf } from '../src/buddy/draw';
import { sanitiseBuddies } from '../src/buddy/save';
import { Actor, masteryLook, TOSS_TIME } from '../src/buddy/stage';
import { POSES } from '../src/buddy/types';
import * as B from '../src/game/balance';
import { computeStage } from '../src/shared/layout';
import { PATIENCE, stepAside } from '../src/render/buddyArt';
import { upgradeText } from '../src/ui/text';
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

describe('a buddy at work', () => {
  const FRAME = 1 / 60;
  const at = (a: Actor, pose: (typeof POSES)[number]): number => a.share[POSES.indexOf(pose)]!;
  const sum = (a: Actor): number => a.share.reduce((x, y) => x + y, 0);

  it('draws back, is on the rock when the chip falls, and is home again within half a second', () => {
    const a = new Actor();
    a.become('pip');
    for (let i = 0; i < 30; i++) a.step(FRAME, 'awake', 99, false);
    a.blow = -0.2;
    let back = 0;
    while (a.blow < 0) {
      a.step(FRAME, 'awake', 99, false);
      back = Math.max(back, at(a, 'windup'));
      expect(sum(a)).toBeCloseTo(1, 6);
    }
    expect(back).toBeGreaterThan(0.6);
    expect(at(a, 'hit')).toBeGreaterThan(0.95);
    while (a.blow < 0.5) a.step(FRAME, 'awake', 99, false);
    expect(at(a, 'idle') + at(a, 'blink')).toBeCloseTo(1, 3);
  });

  it('goes from any pose into any other without a jump', () => {
    const a = new Actor();
    a.become('golem');
    const before = new Float64Array(a.share.length);
    for (let i = 0; i < 600; i++) {
      before.set(a.share);
      if (i % 47 === 20) a.blow = -0.2;
      a.step(FRAME, i % 90 < 30 ? 'glad' : i % 90 < 50 ? 'shut' : 'awake', 99, false);
      a.share.forEach((v, k) => expect(Math.abs(v - before[k]!)).toBeLessThan(0.75));
    }
  });

  it('blinks by itself', () => {
    const a = new Actor();
    a.become('sprite');
    let shut = 0;
    for (let i = 0; i < 60 * 12; i++) {
      a.step(FRAME, 'awake', 99, false);
      if (at(a, 'blink') > 0.9) shut++;
    }
    expect(shut).toBeGreaterThan(3);
    expect(shut).toBeLessThan(90);
  });

  it('with reduced motion throws nothing, breathes not and does no trick', () => {
    const a = new Actor();
    a.become('pip');
    a.tossed = a.trick = 0;
    a.step(TOSS_TIME / 2, 'awake', 99, true);
    expect(a.show).toMatchObject({ still: true, toss: 0, trick: -1 });
    expect(a.give).toBe(0);
  });

  it('is dressed by mastery alone', () => {
    expect([0, 2, 3, 4, 5].map((s) => ({ ...masteryLook(s, {}) }))).toEqual([
      { outfit: false, aura: false }, { outfit: false, aura: false }, { outfit: true, aura: false }, { outfit: true, aura: false }, { outfit: true, aura: true },
    ]);
  });

  it('somebody without a module leaves the old picture to stand in', () => {
    const a = new Actor();
    a.become('nobody');
    a.step(FRAME, 'awake', 99, false);
    expect(a.ready).toBe(false);
    expect(a.canThrow).toBe(false);
  });

  it('knows how far each of them reaches', () => {
    expect(castIds().size).toBeGreaterThanOrEqual(5);
    for (const id of castIds()) {
      const e = extentOf(buddyModule(id)!);
      expect(e.left, id).toBeLessThan(-15);
      expect(e.left, id).toBeGreaterThan(-130);
      expect(e.right, id).toBeGreaterThan(15);
      expect(e.right, id).toBeLessThan(140);
      expect(e.top, id).toBeLessThan(-60);
      expect(e.top, id).toBeGreaterThan(-220);
    }
  });
});

describe('the edge of the screen', () => {
  const none = { x: 0, y: 0 };
  // width, height, and what the header and the dock take: as in layout.test.ts
  it.each([[390, 745, 140, 304], [320, 568, 131, 229], [800, 390, 54, 109]] as const)('cuts nobody at %ix%i, whatever he is doing', (width, height, safeTop, safeBottom) => {
    const { x, size } = computeStage({ width, height, dpr: 2, safeTop, safeBottom, coinTarget: none, gemTarget: none }).buddies[0]!;
    for (const id of castIds()) {
      const a = new Actor();
      a.become(id);
      a.show.outfit = true;
      const s = (size / 100) * a.module!.size;
      let far = 0;
      for (let i = 0; i < 60 * 9; i++) {
        const t = i % 180;
        if (t === 30) a.trick = 0;
        if (t === 130) a.blow = -0.2;
        a.step(1 / 60, t < 90 ? 'awake' : t < 120 || t > 170 ? 'glad' : 'crouch', 99, false);
        const lean = Math.sin(i / 7) * 0.14;
        const step = stepAside(a, x / s, 5 / s, lean, 1.05);
        expect(x + (step + a.left(lean, 1.05)) * s, `${id}, frame ${i}`).toBeGreaterThan(4.99);
        far = Math.max(far, step * s);
      }
      // he steps aside, he does not run into the rock
      expect(far, id).toBeLessThan(size * 0.7);
    }
  });
});

describe('somebody who has just been chosen', () => {
  it('is waited for anew, however long the one before him stood here', () => {
    const a = new Actor();
    a.become('pip');
    for (let i = 0; i < 600; i++) a.step(1 / 60, 'awake', 99, false);
    expect(a.life).toBeGreaterThan(PATIENCE);
    a.become('nobody');
    expect(a.life).toBe(0);
  });
});

describe('what a Buddy level says', () => {
  it('promises no new buddy: they come out of eggs', () => {
    for (let level = 0; level <= B.CHISEL_MAX; level++) {
      const { bought, unlock, gain } = upgradeText(setup({ chiselLevel: level }).engine, 'chisel');
      if (level > 1) expect(`${bought} ${unlock} ${gain}`).not.toMatch(/join|buddy|grown|Pip|Golem|Sprite|Automaton|Sprocket/i);
      if (level > 1) expect(bought).toMatch(/chip/i);
    }
    expect(upgradeText(setup({ chiselLevel: 1 }).engine, 'chisel').bought).toBe('Pip joins you!');
  });

  it('names Pip only when it was he who came', () => {
    const h = setup({ chiselLevel: 1 });
    const { buddies } = h.engine.state();
    buddies.owned.golem = { rocks: 40, seen: true };
    buddies.lead = 'golem';
    expect(upgradeText(h.engine, 'chisel').bought).toMatch(/^Chip bonus/);
  });
});

describe('a save from before the eggs', () => {
  it.each([[0, null, []], [4, 'pip', []], [9, 'sprocket', ['pip']], [22, 'automaton', ['sprite', 'golem']]] as const)(
    'at Buddy level %i keeps everybody at the bench', (level, lead, helpers) => {
      expect(sanitiseBuddies(undefined, level)).toMatchObject({ lead, helpers });
    });
});

describe('the bench of an older save', () => {
  it('keeps as many friends as stood on it, the newest first', () => {
    const bench = (level: number): (string | null)[] => {
      const { lead, helpers } = sanitiseBuddies(undefined, level);
      return [lead, ...helpers];
    };
    expect(bench(0)).toEqual([null]);
    expect(bench(5)).toEqual(['sprocket']);
    expect(bench(8)).toEqual(['sprocket', 'pip']);
    expect(bench(11)).toEqual(['golem', 'sprocket']);
    expect(bench(22)).toEqual(['automaton', 'sprite', 'golem']);
  });
});
