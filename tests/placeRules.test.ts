import { describe, expect, it } from 'vitest';
import * as B from '../src/game/balance';
import { createEngine } from '../src/game/engine';
import {
  createPlaceRules, HOME_SHARE, LATER_SHARE, meetingAt, MARK_PAY, rigRule, rollRule, ruleDraw, RULES, ruleShown, SEAL_PAY, sealStep, seamAt,
  seamHalf, SHOWER_TIME, sparkHalf, STAR_PAY, starAt, STARS_MAX, STARS_MIN, type PlaceRule,
} from '../src/game/placeRules';
import { createStorage } from '../src/save/storage';
import type { ActiveGeode, Zones } from '../src/shared/types';

const zonesAt = (hammerLevel: number): Zones =>
  B.zonesFor({ hammerLevel, hammer: 'standard', fever: false, missStreak: 0 });
const rock = (patch: Partial<ActiveGeode> = {}): ActiveGeode => ({
  id: 1, tier: 2, stars: 1, seed: 7, crystalId: 'x', rarity: 'COMMON', isTeaser: false, isGolden: false, isMega: false,
  hitsNeeded: 1, hitsDone: 0, spawnedAt: 0, trait: null, twinCrystalId: null, look: {} as ActiveGeode['look'],
  pattern: 'plain', patternBonus: 1, hidden: null, ...patch,
});
const host = (tips: string[] = []) => {
  const paid: Array<[number, number]> = [];
  return {
    paid, tips,
    worth: () => 1000, pay: (c: number, g: number) => void paid.push([c, g]),
    knows: (t: string) => tips.includes(t), learn: (t: string) => void (tips.includes(t) || tips.push(t)),
  };
};
/** A seed whose rock carries this rule at this place. */
const seedFor = (id: PlaceRule, tier: number): number => {
  for (let seed = 1; seed < 4000; seed++) if (rollRule(rock({ seed, tier })) === id) return seed;
  throw new Error(`no ${id} at ${tier}`);
};

describe('which rocks carry a rule', () => {
  it('keeps each rule to its place and later ones, at its share', () => {
    const N = 20_000;
    for (let tier = 1; tier <= 9; tier++) {
      const seen: Partial<Record<PlaceRule, number>> = {};
      for (let i = 0; i < N; i++) {
        const id = rollRule(rock({ seed: Math.imul(i + 1, 2654435761) >>> 0, tier }));
        if (id) seen[id] = (seen[id] ?? 0) + 1;
      }
      for (const id of Object.keys(RULES) as PlaceRule[]) {
        const want = tier < RULES[id].place ? 0 : tier === RULES[id].place ? HOME_SHARE : LATER_SHARE;
        expect((seen[id] ?? 0) / N, `${id} at ${tier}`).toBeCloseTo(want, 1);
        if (want === 0) expect(seen[id]).toBeUndefined();
      }
    }
  });

  it('never touches a rock that is special already', () => {
    for (let seed = 0; seed < 500; seed++) {
      for (const patch of [{ isMega: true }, { isGolden: true }, { trait: 'studded' as const }, { pattern: 'offset' as const }]) {
        expect(rollRule(rock({ seed, tier: 9, ...patch }), () => true)).toBeNull();
      }
    }
  });

  it('brings the rule of a new place on the first ordinary rock there', () => {
    const h = host();
    const rules = createPlaceRules(h);
    rules.spawn(rock({ seed: 5, tier: 2 }), true);
    expect(rules.sync(rock({ seed: 5, tier: 2 }), zonesAt(5), true).id).toBe('seam');
    rules.spawn(rock({ seed: 5, tier: 2 }), false);
    expect(rules.sync(rock({ seed: 5, tier: 2 }), zonesAt(5), true).id).toBeNull();
  });
});

describe('the marks', () => {
  it('sets the seam on the amber, clear of the green, so a near miss is still Good', () => {
    for (const level of [1, 10, 40, 100]) {
      const z = zonesAt(level);
      for (let seed = 1; seed < 300; seed++) {
        const at = seamAt(seed, z);
        const half = seamHalf(z);
        expect(Math.abs(at - 0.5) - half).toBeGreaterThan(z.perfectHalf);
        expect(Math.abs(at - 0.5) + half).toBeLessThan(z.goodHalf);
        for (const edge of [-1, 1]) expect(B.gradeForNeedle(at + edge * (half + 0.004), z)).toBe('GOOD');
      }
    }
  });

  it('lets needle and spark meet inside the band that counts, 1,000 rocks and ten passes each', () => {
    const z = zonesAt(1);
    for (let seed = 1; seed <= 1000; seed++) {
      for (let pass = 0; pass < 10; pass++) {
        const m = meetingAt(seed, pass, z);
        expect(Math.abs(m - 0.5) + sparkHalf(z)).toBeLessThan(z.goodHalf);
      }
    }
  });

  it('steps the seal down and never pays less than an ordinary rock', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 60].map(sealStep)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
    for (const pay of SEAL_PAY) expect(pay).toBeGreaterThan(1);
  });

  it('keeps the stars apart and in the air for as long as it says', () => {
    const a = { u: 0, v: 0, k: 0 };
    const b = { u: 0, v: 0, k: 0 };
    for (let seed = 1; seed < 60; seed++) {
      for (let n = STARS_MIN; n <= STARS_MAX; n++) {
        for (let t = 1.5; t < 2.6; t += 0.1) {
          for (let i = 1; i < n; i++) {
            if (!starAt(seed, i - 1, n, t, a) || !starAt(seed, i, n, t, b)) continue;
            expect(Math.hypot(a.u - b.u, a.v - b.v)).toBeGreaterThan(0.4);
          }
        }
        expect(starAt(seed, n - 1, n, SHOWER_TIME + 0.01, a)).toBe(false);
      }
    }
  });
});

describe('the prize', () => {
  it('is paid only for a mark the meter has shown', () => {
    const h = host(['seen-rule-seam']);
    const rules = createPlaceRules(h);
    const seed = seedFor('seam', 2);
    const g = rock({ id: 71, seed, tier: 2 });
    const z = zonesAt(5);
    rules.spawn(g, true);
    const at = rules.sync(g, z, true).center;
    expect(rules.strike(at, 'GOOD')).toBe('GOOD');
    expect(rules.bonus()).toBe(1);
    ruleShown(71);
    expect(rules.strike(at + 0.2, 'GOOD')).toBe('GOOD');
    expect(rules.bonus()).toBe(1);
    expect(rules.strike(at, 'GOOD')).toBe('PERFECT');
    expect(rules.bonus()).toBe(MARK_PAY);
    expect(h.tips).toContain('rule-seam');
    rules.spawn(rock({ id: 72, seed: 1, tier: 1 }), true);
    expect(rules.bonus()).toBe(1);
  });

  it('pays for each star once, and one gem for all of them', () => {
    const h = host();
    const rules = createPlaceRules(h);
    const g = rock({ id: 90, seed: seedFor('shower', 8), tier: 8 });
    rules.spawn(g, true);
    const v = rules.sync(g, zonesAt(30), true);
    rules.opened();
    expect(v.shower.t).toBe(-1); // never shown, never thrown
    ruleShown(90);
    rules.opened();
    expect(v.shower.n).toBeGreaterThanOrEqual(STARS_MIN);
    expect(v.shower.n).toBeLessThanOrEqual(STARS_MAX);
    for (let i = 0; i < v.shower.n; i++) {
      v.shower.caught[i] = true;
      rules.step(0.1);
      rules.step(0.1);
    }
    expect(h.paid.length).toBe(v.shower.n);
    expect(h.paid.reduce((n, [c]) => n + c, 0)).toBe(v.shower.n * 1000 * STAR_PAY);
    expect(h.paid.reduce((n, [, gems]) => n + gems, 0)).toBe(1);
    for (let i = 0; i < 40; i++) rules.step(0.1);
    expect(v.shower.t).toBe(-1);
  });
});

describe('in the game', () => {
  const play = (rig: PlaceRule | null, shown: boolean, place = 2) => {
    let s = 4242;
    const rng = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
    const engine = createEngine({
      storage: createStorage({ getItem: () => null, setItem: () => {}, removeItem: () => {} }), rng, now: () => 1_750_000_000_000,
    });
    engine.setTutorial(B.TUTORIAL_DONE);
    engine.update(0.05);
    Object.assign(engine.state(), { unlockedTier: place, selectedTier: place });
    engine.selectTier(place);
    if (rig) rigRule(rig);
    let coins = 0;
    engine.on((e) => {
      if (e.type === 'split') coins = e.result.coins;
    });
    engine.update(0.5);
    const id = engine.view().geode.id;
    if (shown) ruleShown(id);
    for (let i = 0; i < 4000 && engine.view().phase === 'IDLE'; i++) {
      engine.update(0.004);
      const v = engine.view();
      const target = v.rule?.half ? v.rule.center : 0.7;
      if (Math.abs(v.needle - target) < 0.012) engine.tap();
    }
    for (let i = 0; i < 40; i++) engine.update(0.05);
    return { coins, dice: s };
  };

  it('draws no dice of the game and changes no pay while nobody has seen a mark', () => {
    const a = play(null, false);
    const b = play(null, false);
    expect(a).toEqual(b);
    expect(a.coins).toBeGreaterThan(0);
  });

  it('gives every rock the same number of its own', () => {
    expect(ruleDraw(5, 1)).toBe(ruleDraw(5, 1));
    expect(ruleDraw(5, 1)).not.toBe(ruleDraw(5, 2));
  });
});
