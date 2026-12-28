/** Leaving the app for a moment, for good, and beside a second tab; and travelling with a rock that is half broken. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getCrystal, getTier } from '../src/data/catalog';
import * as B from '../src/game/balance';
import { FIRST_OFFER_SECONDS } from '../src/game/engine';
import type { GeodeDebug, SaveState } from '../src/shared/types';
import { COMMON, crack, EPIC, type Harness, HOUR, setup, strike } from './harness';

const MINUTE = 60_000;
const paid = (h: Harness, source: string): number[] => h.of('payout').filter((p) => p.source === source).map((p) => p.coins);

const offered = (h: Harness = setup({}, EPIC)): { h: Harness; value: number } => {
  crack(h, 'GOOD');
  h.until(() => h.engine.view().recutOffer !== null, 4);
  return { h, value: h.engine.view().recutOffer!.value };
};

const leave = (h: Harness, ms: number): void => {
  h.engine.onHidden();
  h.clock += ms;
  h.engine.onVisible();
};

describe('away with a crystal in hand', () => {
  it('asks again after a short absence, and pays once', () => {
    const { h, value } = offered();
    const before = h.engine.view().recutOffer!.timeLeft;
    const rock = h.engine.view().geode.id;
    h.engine.onHidden();
    expect(h.stored().coins).toBe(value); // as if sold
    expect(h.stored().lifetimeCoins).toBe(value);
    expect(h.engine.state().coins).toBe(0);
    h.step(30); // a browser that goes on drawing takes nothing from the time to choose
    h.clock += MINUTE;
    h.engine.onVisible();
    expect(h.engine.view().recutOffer).toMatchObject({ value, timeLeft: before });
    expect(h.engine.view().geode.id).toBe(rock);
    h.engine.sellOffer();
    expect(paid(h, 'sell')).toEqual([value]);
    expect(h.engine.state().coins).toBe(value);
    expect(h.stored().coins).toBe(value);
  });

  it('pays once too however often the page is hidden, and whatever hides it', () => {
    const { h, value } = offered();
    for (let i = 0; i < 5; i++) {
      h.engine.onHidden(); // visibilitychange, then pagehide
      h.engine.onHidden();
      expect(h.stored().coins).toBe(value);
      h.engine.onVisible();
      expect(h.stored().coins).toBe(value);
    }
    h.step(FIRST_OFFER_SECONDS + 1);
    expect(h.engine.state().coins).toBe(value);
    expect(h.stored().coins).toBe(value);
  });

  it('can still be cut again after the return', () => {
    const { h, value } = offered();
    leave(h, 1000);
    h.engine.startRecut();
    expect(h.engine.view().phase).toBe('RECUT');
    leave(h, 1000); // the wheel waits as well
    expect(h.engine.view().phase).toBe('RECUT');
    expect(h.stored().coins).toBe(value);
    h.step(B.RECUT_TIMEOUT + 1);
    expect(h.engine.state().coins).toBe(value);
  });

  it('is sold when the app is killed while hidden', () => {
    const { h, value } = offered(setup({ goals: [{ index: 0, tier: 1, progress: 0 }] }, EPIC));
    h.engine.onHidden();
    h.reload();
    expect(h.engine.state().coins).toBe(value);
    expect(h.engine.state().lifetimeCoins).toBe(value);
    expect(h.engine.view().recutOffer).toBeNull();
    h.step(20);
    expect(h.engine.state().coins).toBe(value);
  });

  it('is the same save whether it was sold or killed', () => {
    const { h } = offered();
    h.engine.onHidden();
    const killed = h.stored();
    h.engine.onVisible();
    h.engine.sellOffer();
    const sold = h.stored();
    for (const key of ['coins', 'lifetimeCoins', 'gems', 'records', 'artisanXp', 'artisanLevel'] as const) expect(killed[key]).toEqual(sold[key]);
    expect(killed.goals.map((g) => g.progress)).toEqual(sold.goals.map((g) => g.progress));
  });

  it('is sold on a return after a long time', () => {
    const { h, value } = offered();
    leave(h, HOUR);
    expect(h.engine.view().recutOffer).toBeNull();
    expect(paid(h, 'sell')).toEqual([value]);
    h.step(3);
    expect(h.engine.view().phase).toBe('IDLE');
    expect(h.stored().coins).toBe(value);
  });

  it('is not paid twice with a second tab', () => {
    const data = new Map<string, string>();
    const { h: one, value } = offered(setup({}, EPIC, true, data));
    one.engine.onHidden();
    const two = setup({}, COMMON, true, data); // opened from what the first left behind
    expect(two.engine.state().coins).toBe(value);
    two.engine.onHidden();
    one.engine.onVisible();
    one.engine.sellOffer();
    one.engine.flush();
    expect(one.engine.state().coins).toBe(value);
    expect(two.stored().coins).toBe(value);
    two.engine.onVisible();
    two.engine.flush();
    expect(one.stored().coins).toBe(value);
  });
});

describe('away in the middle of a Gold Fever', () => {
  const burning = (data?: Map<string, string>): Harness => {
    const h = setup({ feverCharge: B.FEVER_EVERY }, COMMON, true, data);
    h.until(() => h.engine.view().frenzy !== null, 3);
    for (let i = 0; i < 30; i++) {
      h.engine.tap();
      h.step(0.1);
    }
    return h;
  };

  it('goes on where it was, and pays its total once', () => {
    const h = burning();
    const { total, count, timeLeft } = h.engine.view().frenzy!;
    expect(total).toBeGreaterThan(0);
    h.engine.onHidden();
    expect(h.stored().coins).toBe(total);
    h.step(30);
    h.clock += MINUTE;
    h.engine.onVisible();
    expect(h.engine.view().feverActive).toBe(true);
    expect(h.engine.view().frenzy).toMatchObject({ total, count, timeLeft });
    expect(h.of('frenzy-end')).toHaveLength(0);
    h.engine.tap();
    h.until(() => !h.engine.view().feverActive, 12);
    const end = h.of('frenzy-end');
    expect(end).toHaveLength(1);
    expect(paid(h, 'fever')).toEqual([end[0]!.total]);
    expect(h.engine.state().coins).toBe(end[0]!.total);
    expect(h.stored().coins).toBe(end[0]!.total);
  });

  it('is paid in full when the app is killed while hidden', () => {
    const killed = burning();
    killed.engine.onHidden();
    killed.reload();
    const stayed = burning(); // the same taps, ended by a long absence
    leave(stayed, HOUR);
    expect(paid(stayed, 'fever')).toHaveLength(1);
    expect(stayed.engine.view().frenzy).toBeNull();
    const [a, b] = [killed.stored(), stayed.stored()] as [SaveState, SaveState];
    for (const key of ['coins', 'lifetimeCoins', 'gems', 'records', 'artisanXp', 'artisanLevel', 'masteryStars'] as const) expect(a[key]).toEqual(b[key]);
    expect(a.goals.map((g) => g.progress)).toEqual(b.goals.map((g) => g.progress));
    expect(killed.engine.view().frenzy).toBeNull();
  });

  it('is not paid twice with a second tab', () => {
    const data = new Map<string, string>();
    const one = burning(data);
    one.engine.onHidden();
    const { total } = one.engine.view().frenzy!;
    const two = setup({}, COMMON, true, data);
    expect(two.engine.state().coins).toBe(total);
    two.engine.onHidden();
    one.engine.onVisible();
    one.engine.flush();
    expect(one.engine.state().coins).toBe(total);
    expect(two.stored().coins).toBe(total);
  });

  it('wakes on a tap when the page never said that it is back', () => {
    const h = burning();
    h.engine.onHidden();
    const { timeLeft } = h.engine.view().frenzy!;
    h.engine.tap();
    h.step(0.5);
    expect(h.engine.view().frenzy!.timeLeft).toBeLessThan(timeLeft);
  });
});

describe('travelling with a touched rock', () => {
  afterEach(() => vi.unstubAllGlobals());
  const open = (): { h: Harness; debug: GeodeDebug } => {
    const win: { __GEODE_DEBUG__?: GeodeDebug } = {};
    vi.stubGlobal('window', win);
    const h = setup({ unlockedTier: 6, selectedTier: 5, hammerLevel: 30, tierCracks: [0, 0, 0, 0, 40, 0, 0, 0, 0] });
    return { h, debug: win.__GEODE_DEBUG__! };
  };
  const RIGS = {
    Mega: { rig: (d: GeodeDebug) => d.forceMega(), hits: B.MEGA_HITS },
    armoured: { rig: (d: GeodeDebug) => d.forceTrait('armored'), hits: B.ARMORED_HITS },
  };
  const cases = Object.entries(RIGS).flatMap(([name, { hits }]) => Array.from({ length: hits - 1 }, (_, i) => [name, i + 1] as const));

  it.each(cases)('one (%s) comes along after blow %i, and belongs to the new place', (name, blows) => {
    const { h, debug } = open();
    RIGS[name as keyof typeof RIGS].rig(debug);
    for (let i = 0; i < blows; i++) strike(h, 'GOOD');
    const old = { ...h.engine.view().geode };
    const spawns = h.of('spawn').length;
    expect(h.engine.selectTier(6)).toBe(true);
    const now = h.engine.view().geode;
    expect(now).toMatchObject({
      id: old.id, seed: old.seed, hitsDone: blows, hitsNeeded: old.hitsNeeded, isMega: old.isMega, trait: old.trait,
      pattern: old.pattern, patternBonus: old.patternBonus, rarity: old.rarity, tier: 6, stars: B.masteryStars(0),
    });
    expect(now.look).not.toEqual(old.look);
    expect(getTier(6).crystalIds).toContain(now.crystalId);
    expect(getCrystal(now.crystalId).rarity).toBe(getCrystal(old.crystalId).rarity);
    expect(h.of('spawn')).toHaveLength(spawns); // nothing new drops in
    const { result } = crack(h, 'GOOD');
    expect(result.crystalId).toBe(now.crystalId);
    expect(h.engine.state().tierCracks[5]).toBe(1);
    expect(h.engine.state().tierCracks[4]).toBe(40);

    // and it pays what the same rock pays when it stood there all the time
    const { h: home, debug: there } = open();
    home.engine.selectTier(6);
    RIGS[name as keyof typeof RIGS].rig(there);
    expect(crack(home, 'GOOD').result.coins).toBe(result.coins);
  });

  it('is the old rock again on the way back, with its blows', () => {
    const { h, debug } = open();
    debug.forceMega();
    strike(h, 'GOOD');
    const { look, id } = h.engine.view().geode;
    h.engine.selectTier(6);
    h.engine.selectTier(5);
    expect(h.engine.view().geode).toMatchObject({ look, id, tier: 5, stars: B.masteryStars(40), hitsDone: 1 });
  });

  it('comes along under a falling hammer too', () => {
    const { h, debug } = open();
    debug.forceMega();
    h.until(() => (h.engine.tap(), h.of('swing').length > 0), 5);
    h.engine.selectTier(6);
    expect(h.engine.view().geode).toMatchObject({ tier: 6, hitsDone: 0 });
    h.until(() => h.of('impact').length > 0, 2);
    expect(h.engine.view().geode).toMatchObject({ tier: 6, hitsDone: 1 });
  });
});
