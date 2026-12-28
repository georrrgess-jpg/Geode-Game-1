/** Radiant crystals, the local expert and the cart mole (docs/DESIGN_V7.md, 5.7 to 5.9). */
import { describe, expect, it } from 'vitest';
import { CRYSTALS, getCrystal, getTier, MAX_TIER, TIERS } from '../src/data/catalog';
import * as B from '../src/game/balance';
import { createCritter, MOLE_CROSSING, MOLE_EVERY, MOLE_ODDS, prizeOf, rollMolePrize } from '../src/game/critter';
import { createEngine } from '../src/game/engine';
import { RADIANT_SURE_AT, radiantChance, radiantInfo, radiantRows, rollRadiant } from '../src/game/radiant';
import { createStorage } from '../src/save/storage';
import type { GameEvent, HitGrade, Rarity, SaveState } from '../src/shared/types';
import { simulate } from './pacing';

const dice = (seed: number) => (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;

function game(raw: object | null = null, seed = 5) {
  let memory: string | null = raw ? JSON.stringify(raw) : null;
  const storage = createStorage({ getItem: () => memory, setItem: (_k, v) => void (memory = v), removeItem: () => void (memory = null) });
  const engine = createEngine({ storage, rng: dice(seed), now: () => 1_750_000_000_000 });
  engine.setTutorial(B.TUTORIAL_DONE);
  if (!raw) (engine.state() as SaveState).unlockedTier = 3;
  const events: GameEvent[] = [];
  engine.on((e) => void events.push(e));
  return { engine, events, storage, state: engine.state() as SaveState };
}

const own = (state: SaveState, ...tiers: number[]): void => {
  for (const t of tiers) for (const id of getTier(t).crystalIds) state.discovered[id] = 3;
};

describe('Radiant crystals', () => {
  let lone = '';
  const crystalOf = (rarity: Rarity) => CRYSTALS.find((c) => c.tier === 2 && c.rarity === rarity)!;

  it('comes by the rarity of the crystal and by the first blow', () => {
    const { state } = game();
    own(state, 1, 2);
    const N = 120_000;
    const rate = (rarity: Rarity, grade: HitGrade): number => {
      const rand = dice(99);
      let n = 0;
      for (let i = 0; i < N; i++) if (rollRadiant(state, rand, crystalOf(rarity), rarity, grade)) n++;
      return n / N;
    };
    for (const [rarity, oneIn] of [['COMMON', 200], ['RARE', 60], ['EPIC', 20], ['MYTHIC', 5]] as const) {
      expect(rate(rarity, 'PERFECT') * oneIn, rarity).toBeGreaterThan(0.85);
      expect(rate(rarity, 'PERFECT') * oneIn, rarity).toBeLessThan(1.15);
      expect(radiantChance(rarity, 'JACKPOT')).toBeCloseTo(2 / oneIn);
      expect(radiantChance(rarity, 'GOOD')).toBeCloseTo(0.5 / oneIn);
      expect(rate(rarity, 'MISS')).toBe(0);
    }
  });

  it('waits for a full shelf, and only a crystal already found can shine', () => {
    const { state } = game();
    const always = (): number => 0;
    const crystal = getCrystal(getTier(1).crystalIds[0]!);
    state.discovered[crystal.id] = 4;
    expect(rollRadiant(state, always, crystal, 'COMMON', 'PERFECT')).toBe(false);
    own(state, 1);
    expect(radiantInfo(state).open).toBe(true);
    expect(rollRadiant(state, always, crystal, 'COMMON', 'PERFECT')).toBe(true);
    expect(rollRadiant(state, always, crystalOf('COMMON'), 'COMMON', 'PERFECT')).toBe(false);
  });

  it('the guarantee waits for a crystal that is still missing its own', () => {
    const { state } = game();
    own(state, 1);
    const [first, second] = getTier(1).crystalIds.map(getCrystal);
    state.radiant = { [first!.id]: 1 };
    state.radiantDry = RADIANT_SURE_AT;
    const never = (): number => 0.999;
    expect(rollRadiant(state, never, first!, first!.rarity, 'GOOD')).toBe(false);
    expect(rollRadiant(state, never, second!, second!.rarity, 'GOOD')).toBe(true);
    state.radiantDry = RADIANT_SURE_AT - 1;
    expect(rollRadiant(state, never, second!, second!.rarity, 'GOOD')).toBe(false);
  });

  it('a full row pays once, and prints as full', () => {
    const { state, engine } = game();
    const before = engine.coinMultiplier();
    state.radiant = Object.fromEntries(getTier(2).crystalIds.slice(1).map((id) => [id, 2]));
    expect(radiantRows(state)).toBe(0);
    state.radiant[getTier(2).crystalIds[0]!] = 1;
    expect(radiantRows(state)).toBe(1);
    expect(engine.coinMultiplier() - before).toBeCloseTo(B.RADIANT_ROW_BONUS);
    state.radiant[getTier(2).crystalIds[0]!] = 9;
    expect(engine.coinMultiplier() - before).toBeCloseTo(B.RADIANT_ROW_BONUS);
    expect(radiantInfo(state).rows[1]).toEqual({ found: 6, full: true });
  });

  it.each([false, true])('a Radiant find never asks to sell or cut, and pays keys only for a full row (%s)', (last) => {
    const { engine, events, state } = game();
    own(state, 1);
    // the same dice find the same crystal both times: here it is the last one missing
    if (last) state.radiant = Object.fromEntries(getTier(1).crystalIds.filter((id) => id !== lone).map((id) => [id, 1]));
    const debug = { crack: 0 };
    // the guarantee makes the next find one
    state.radiantDry = RADIANT_SURE_AT;
    while (debug.crack++ < 4000 && !events.some((e) => e.type === 'radiant')) {
      engine.update(1 / 30);
      if (engine.view().phase === 'IDLE' && Math.abs(engine.view().needle - engine.view().zones.center) < 0.05) engine.tap();
    }
    const at = events.findIndex((e) => e.type === 'radiant');
    expect(at).toBeGreaterThan(-1);
    expect(events[at]).toMatchObject({ isNew: true });
    lone = (events[at] as Extract<GameEvent, { type: 'radiant' }>).crystalId;
    expect(events.slice(at).filter((e) => e.type === 'vault-keys' && e.source === 'radiant')).toEqual(
      last ? [expect.objectContaining({ amount: 3 })] : [],
    );
    expect(events.slice(at).some((e) => e.type === 'recut-offer')).toBe(false);
    expect(state.radiantDry).toBe(0);
  });

  it('pays a row that was full before version 8 once, on loading', () => {
    const radiant = Object.fromEntries(getTier(1).crystalIds.map((id) => [id, 1]));
    const { engine, events, storage } = game({ version: 2, tutorial: 99, discovered: radiant, radiant, vault: { gifted: true } });
    engine.setPaused(false);
    engine.update(1 / 30);
    expect(events.filter((e) => e.type === 'vault-keys')).toEqual([{ type: 'vault-keys', amount: 3, source: 'radiant', keys: 3 }]);
    engine.flush();
    const again = createEngine({ storage, rng: dice(5), now: () => 1_750_000_000_000 });
    again.setPaused(false);
    again.update(1 / 30);
    expect(again.state().vault.keys).toBe(3);
  });

  it('loads an old save without any', () => {
    const { state } = game({ version: 2, tutorial: 99, coins: 50, discovered: { 'pebble-agate': 2 } });
    expect(state.radiant).toEqual({});
    expect(state.radiantDry).toBe(0);
    expect(radiantInfo(state).rows).toHaveLength(MAX_TIER);
  });

  it('a row takes the average player about an hour to an hour and a half at one place', () => {
    const took: number[] = [];
    for (const home of [3, 4, 5]) {
      // twice as many players as before version 8: the mean of 21 swung between 55 and 80 with the seeds alone
      for (const seed of [0, 7].flatMap((off) => Array.from({ length: 7 }, (_, i) => 1013 * (i + 1) + off))) {
        const r = simulate({ hours: 7, seed, home, digs: false, untilRow: home });
        took.push((r.rowAt[home] ?? 420) - r.tierAt[home]!);
      }
    }
    const mean = took.reduce((n, x) => n + x, 0) / took.length;
    expect(mean, `minutes: ${took.map(Math.round).join(', ')}`).toBeGreaterThanOrEqual(60);
    expect(mean, `minutes: ${took.map(Math.round).join(', ')}`).toBeLessThanOrEqual(100);
  }, 240_000);
});

describe('the local expert', () => {
  const pay = (tier: number, stars: number, best?: { tier: number; stars: number }): number =>
    B.crackWorth({ tier, stars, best, hammerLevel: 1, globalMult: 100 });

  it('pays 40% of the best place and 15% more a star, in full at five', () => {
    const best = { tier: 5, stars: 1 };
    expect([1, 2, 3, 4, 5].map((stars) => Math.round(B.expertShare(1, stars, best) * 100))).toEqual([40, 55, 70, 85, 100]);
    expect(pay(1, 5, best) / pay(5, 1)).toBeCloseTo(1, 1);
    expect(pay(1, 1, best) / pay(5, 1)).toBeCloseTo(0.4, 1);
  });

  it('never pays less than the place is worth, and leaves the best place alone', () => {
    for (let tier = 1; tier <= MAX_TIER; tier++) {
      for (let stars = 1; stars <= 5; stars++) {
        const best = { tier: MAX_TIER, stars: 1 };
        expect(pay(tier, stars, best)).toBeGreaterThanOrEqual(pay(tier, stars) * 0.99);
        expect(pay(tier, stars, { tier, stars })).toBe(pay(tier, stars));
      }
    }
    expect(TIERS).toHaveLength(MAX_TIER);
  });
});

describe('the cart mole', () => {
  const mole = (seed = 3) => {
    let chosen = 0;
    const m = createCritter({ rng: dice(seed), worth: () => 100, chosen: () => void chosen++ });
    return { m, chosen: () => chosen };
  };

  it('comes after 2.5 to 4 minutes of active play and crosses in 8 seconds', () => {
    for (let seed = 1; seed < 30; seed++) {
      const { m, chosen } = mole(seed);
      let t = 0;
      for (; !m.view() && t < 600; t += 0.05) m.update(0.05, true);
      expect(t).toBeGreaterThanOrEqual(MOLE_EVERY[0] - 0.1);
      expect(t).toBeLessThanOrEqual(MOLE_EVERY[1] + 0.1);
      expect(chosen()).toBe(1);
      const prize = m.view()!.prize;
      let crossing = 0;
      // he keeps going whatever comes up behind him
      for (; m.view() && crossing < 60; crossing += 0.05) {
        expect(m.view()!.prize).toBe(prize);
        m.update(0.05, false);
      }
      expect(crossing).toBeCloseTo(MOLE_CROSSING, 0);
      expect(m.claim()).toBeNull();
    }
  });

  it('does not count time, or come, while he must stay clear', () => {
    const { m } = mole();
    for (let t = 0; t < 2000; t += 0.1) m.update(0.1, false);
    expect(m.view()).toBeNull();
  });

  it('carries what his tip says, over ten thousand visits', () => {
    const rng = dice(11);
    const seen: Record<string, number> = {};
    for (let i = 0; i < 10_000; i++) {
      const kind = rollMolePrize(rng);
      seen[kind] = (seen[kind] ?? 0) + 1;
    }
    for (const { kind, chance } of MOLE_ODDS) expect(Math.abs(seen[kind]! / 10_000 - chance), kind).toBeLessThan(0.015);
    expect(MOLE_ODDS.reduce((n, o) => n + o.chance, 0)).toBeCloseTo(1);
    expect(prizeOf('coins', 100)).toEqual({ kind: 'coins', amount: 1000 });
  });

  it('pays once, and never shows in the tutorial or to a player who has stopped', () => {
    const { m } = mole();
    m.force('keys');
    expect(m.claim()).toEqual({ kind: 'keys', amount: 1 });
    expect(m.claim()).toBeNull();
    const idle = game();
    for (let t = 0; t < 400; t += 0.1) idle.engine.update(0.1);
    expect(idle.events.some((e) => e.type === 'critter-out')).toBe(false);
    idle.engine.claimCritter();
    expect(idle.events.some((e) => e.type === 'critter')).toBe(false);
  });
});
