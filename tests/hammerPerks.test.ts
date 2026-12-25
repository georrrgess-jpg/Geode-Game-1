import { describe, expect, it } from 'vitest';
import { ALL_HAMMERS } from '../src/data/catalog';
import * as B from '../src/game/balance';
import { createEngine } from '../src/game/engine';
import { createPerks, perkCoins, PERK_PIPS, PERKS } from '../src/game/hammerPerks';
import { createStorage, defaultSave, SAVE_KEY } from '../src/save/storage';
import type { GameEvent, HammerId, SaveState } from '../src/shared/types';
import { COMMON, crack, strike, T0, type Harness, type Of } from './harness';

/** The harness of the other tests, with the perks asked for as the live game does. */
function player(hammer: HammerId, perks: boolean, dice: () => number = () => COMMON, save: Partial<SaveState> = {}): Harness {
  const data = new Map<string, string>();
  data.set(SAVE_KEY, JSON.stringify({
    ...defaultSave(T0), tutorial: B.TUTORIAL_DONE, tips: [B.STUDDED_INTRO_DONE], ownedHammers: [hammer], equippedHammer: hammer, ...save,
  }));
  const storage = createStorage({
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  });
  const events: GameEvent[] = [];
  const engine = createEngine({ storage, rng: dice, now: () => T0, perks });
  engine.on((e) => events.push(e));
  engine.update(1 / 60);
  return {
    engine, events, rng: COMMON, clock: T0,
    of: <T extends GameEvent['type']>(type: T) => events.filter((e): e is Of<T> => e.type === type),
    stored: () => storage.load(),
    step(seconds: number, dt = 1 / 60) {
      for (let t = 0; t < seconds; t += dt) engine.update(dt);
    },
    until(done: () => boolean, maxSeconds = 20, dt = 1 / 60) {
      for (let t = 0; !done(); t += dt) {
        if (t > maxSeconds) throw new Error(`not reached within ${maxSeconds}s`);
        engine.update(dt);
      }
    },
    reload: () => {},
  };
}

const lcg = (seed: number) => {
  let s = seed;
  return (): number => (s = (s * 16807) % 2147483647) / 2147483647;
};

/** Eight Perfects to fill it, then the one that sets it off. */
function fire(h: Harness): Of<'perk-fire'> {
  for (let i = 0; i < 40 && h.of('perk-fire').length === 0; i++) crack(h);
  return h.of('perk-fire')[0]!;
}

describe('hammer perks', () => {
  it('names a perk for every special hammer', () => {
    for (const { id } of ALL_HAMMERS) {
      expect(PERKS[id].name.length).toBeGreaterThan(3);
      expect(PERKS[id].line.length).toBeLessThan(64);
      expect(PERKS[id].share ?? 0).toBeLessThanOrEqual(0.1);
    }
  });

  it('fills with eight Perfects and goes off on the next one that opens a rock', () => {
    const p = createPerks();
    for (let i = 1; i < PERK_PIPS; i++) expect(p.hit('cosmic', true)).toBe('pip');
    expect(p.hit('cosmic', false)).toBe('full');
    expect(p.hit('cosmic', false)).toBe('none'); // a Mega's middle blow keeps it
    expect(p.view('cosmic')).toMatchObject({ pips: PERK_PIPS, ready: true });
    expect(p.hit('cosmic', true)).toBe('fire');
    expect(p.view('cosmic')).toMatchObject({ pips: 0, ready: false });
  });

  it('starts over with another hammer, and the trusty one has none', () => {
    const p = createPerks();
    p.hit('ember', true);
    expect(p.view('ember')?.pips).toBe(1);
    expect(p.view('drill')?.pips).toBe(0);
    expect(p.view('standard')).toBeNull();
    expect(p.hit('standard', true)).toBe('none');
  });

  it('is not charged by anything less than a Perfect', () => {
    const h = player('cosmic', true);
    crack(h, 'GOOD');
    crack(h, 'MISS');
    expect(h.of('perk-charge')).toHaveLength(0);
    crack(h);
    expect(h.of('perk-charge')).toMatchObject([{ id: 'cosmic', pips: 1, max: PERK_PIPS, full: false }]);
  });

  it.each(ALL_HAMMERS.map((d) => d.id))('pays what the card says: %s', (id) => {
    const h = player(id, true);
    const shot = fire(h);
    expect(h.of('perk-charge').at(-1)).toMatchObject({ pips: PERK_PIPS, full: true });
    const split = h.of('split').at(-1)!.result;
    expect(shot).toMatchObject({ id, coins: perkCoins(id, split.coins), gems: PERKS[id].gems ?? 0 });
    expect(shot.coins).toBeLessThanOrEqual(Math.max(1, split.coins * 0.1));
    expect(h.engine.view().perk).toMatchObject({ id, pips: 0, ready: false, shield: id === 'guard' });
    const cracks = h.of('split').length;
    if (id === 'drill') expect(h.engine.state().chestCharge).toBe(cracks + 1);
    if (id === 'fever') expect(h.engine.state().feverCharge).toBe(cracks + 1);
  });

  it('raises a spare shield that saves one more streak', () => {
    const h = player('guard', true);
    fire(h);
    strike(h, 'MISS'); // the hammer's own shield
    strike(h, 'MISS'); // the spare one
    expect(h.of('streak-saved')).toHaveLength(2);
    expect(h.of('streak-lost')).toHaveLength(0);
    expect(h.engine.view().perk?.shield).toBe(false);
    strike(h, 'MISS');
    expect(h.of('streak-lost')).toHaveLength(1);
  });

  it('leaves every rock and its pay alone: the same dice pay the same, plus the perk', () => {
    for (const id of ['cosmic', 'prism', 'drill'] as const) {
      const run = (perks: boolean): Harness => {
        const h = player(id, perks, lcg(4711), { hammerLevel: 12, coins: 0 });
        for (let i = 0; i < 60; i++) crack(h);
        return h;
      };
      const plain = run(false);
      const live = run(true);
      expect(plain.of('perk-fire')).toHaveLength(0);
      expect(plain.of('perk-charge')).toHaveLength(0);
      expect(plain.engine.view().perk).toBeNull();
      const pay = (h: Harness): number[] => h.of('split').map((e) => e.result.coins);
      expect(pay(live)).toEqual(pay(plain));
      const shots = live.of('perk-fire');
      expect(shots.length).toBeGreaterThanOrEqual(5);
      const total = pay(plain).reduce((a, b) => a + b, 0);
      const extra = shots.reduce((n, e) => n + e.coins, 0);
      expect(live.engine.state().lifetimeCoins - plain.engine.state().lifetimeCoins).toBe(extra);
      // tiny on average, even for a player who never misses
      expect(extra / total).toBeLessThan(0.025);
    }
  });
});
