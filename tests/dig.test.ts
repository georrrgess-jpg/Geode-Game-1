/** The Deep Dig: the run rules, its economy, its saving and its place in the engine. */
import { describe, expect, it } from 'vitest';
import * as D from '../src/dig/data';
import { createDig, defaultDig, offerFor, sanitizeDig, type DigModel } from '../src/dig/model';
import type { DigEvent, DigRun, DigSave } from '../src/dig/types';
import { ALL_HAMMERS } from '../src/data/catalog';
import { sanitizeSave } from '../src/save/storage';
import type { EquippedHammer } from '../src/shared/types';
import { crack, setup } from './harness';

const WORTH = 1000;

function make(patch: Partial<DigSave> = {}, cracks = 100, seed = 7) {
  let s = seed;
  const h = {
    save: { ...defaultDig(), opened: true, lanterns: 5, ...patch } as DigSave,
    cracks, hammer: 'standard' as EquippedHammer, clock: 0, coins: 0, gems: 0, hammers: [] as string[], saves: 0, events: [] as DigEvent[],
  };
  const dig = createDig({
    data: () => h.save,
    totalCracks: () => h.cracks,
    crackWorth: () => WORTH,
    rng: () => (s = (s * 16807) % 2147483647) / 2147483647,
    pay: (c, g) => { h.coins += c; h.gems += g; },
    grantHammer: (id) => { if (!h.hammers.includes(id)) h.hammers.push(id); },
    save: () => { h.saves++; },
    grantXp: () => {},
    equippedHammer: () => h.hammer,
    now: () => h.clock,
  });
  dig.on((e) => h.events.push(e));
  return { h, dig };
}

type Aim = 'perfect' | 'good' | 'miss';
function hit(dig: DigModel, aim: Aim = 'perfect'): void {
  for (let i = 0; i < 4000; i++) {
    dig.tick(0.004);
    const v = dig.view();
    const n = v.needle;
    const perfect = n > v.zones.perfect[0] && n < v.zones.perfect[1];
    const good = n >= v.zones.good[0] && n <= v.zones.good[1];
    const want = aim === 'perfect' ? perfect : aim === 'good' ? good && !perfect : !good;
    if (want && dig.strike()) return;
  }
  throw new Error('no strike landed');
}

/** Perfect play down to `floor`, leaving the run at the bank-or-descend choice. */
function clearTo(dig: DigModel, floor: number): void {
  if (!dig.view().save.run) expect(dig.start()).toBe(true);
  for (;;) {
    const v = dig.view();
    const run = v.save.run!;
    if (v.phase === 'relic') dig.pickRelic(run.offer[0]!);
    else if (v.phase === 'choice') {
      if (run.floor >= floor) return;
      dig.descend();
    } else hit(dig);
  }
}

describe('lanterns', () => {
  it('stays shut until 40 cracks, then hands out two and fills one every 25', () => {
    const { h, dig } = make({ opened: false, lanterns: 0 }, 39);
    dig.crack();
    expect(dig.view()).toMatchObject({ unlocked: false, phase: 'idle' });
    expect(dig.view().unlockHint).toContain('39/40');
    expect(dig.start()).toBe(false);
    h.cracks = 40;
    dig.crack();
    expect(h.save.lanterns).toBe(2);
    for (let i = 0; i < 24; i++) dig.crack();
    expect(h.save.lanterns).toBe(2);
    dig.crack();
    expect(h.save).toMatchObject({ lanterns: 3, charge: 0 });
    for (let i = 0; i < 500; i++) dig.crack();
    expect(h.save).toMatchObject({ lanterns: 5, charge: 0 });
  });

  it('spends one a run and starts no second run over a live one', () => {
    const { h, dig } = make({ lanterns: 1 });
    expect(dig.start()).toBe(true);
    expect(h.save).toMatchObject({ lanterns: 0, runs: 1 });
    expect(h.save.run).toMatchObject({ floor: 1, stability: 3, phase: 'floor', rockHp: D.hpFor(1) });
    expect(dig.start()).toBe(false);
  });
});

describe('a run', () => {
  it('grades strikes, builds a combo and costs stability on a miss', () => {
    const { h, dig } = make();
    dig.start();
    hit(dig, 'good');
    expect(h.events.at(-1)).toMatchObject({ type: 'strike', grade: 'GOOD', damage: 10, combo: 0 });
    expect(dig.strike(), 'no double tap').toBe(false);
    dig.tick(0.05);
    hit(dig, 'miss');
    expect(h.save.run!.stability).toBe(2);
  });

  it('clears floors into an unbanked haul, offers relics on every second one and banks it', () => {
    const { h, dig } = make();
    clearTo(dig, 1);
    expect(h.save.run!.haul).toEqual({ coins: Math.round(0.6 * D.DIG_PAY * D.CRACK_AVG_START * WORTH), gems: 0, ore: 2 });
    expect(h.coins).toBe(0);
    dig.descend();
    while (dig.view().phase === 'floor') hit(dig);
    expect(dig.view().phase).toBe('relic');
    const offer = h.save.run!.offer;
    expect(new Set(offer).size).toBe(3);
    expect(dig.bank()).toBe(false);
    expect(dig.pickRelic('nothing')).toBe(false);
    expect(dig.pickRelic(offer[1]!)).toBe(true);
    expect(h.save.relicsSeen).toEqual([offer[1]]);
    const haul = h.save.run!.haul;
    expect(dig.bank()).toBe(true);
    expect([h.coins, h.gems, h.save.ore]).toEqual([haul.coins, haul.gems, haul.ore]);
    expect(dig.view().phase).toBe('over');
    expect(dig.bank()).toBe(false);
    expect(dig.close()).toBe(true);
    expect(dig.view().phase).toBe('idle');
  });

  it('caves in at no stability, keeping only the satchel share', () => {
    for (const [satchel, share] of [[0, 0.25], [5, 0.75]] as const) {
      const { h, dig } = make({ gear: { picks: 0, lamp: 0, satchel, rope: 0, assay: 0 } });
      clearTo(dig, 3);
      h.save.run!.relics = [];
      const haul = h.save.run!.haul;
      dig.descend();
      while (dig.view().phase === 'floor') hit(dig, 'miss');
      expect(h.coins).toBe(Math.floor(haul.coins * share));
      expect(h.events.at(-1)!.type).toBe('collapse');
      expect(h.save.run).toMatchObject({ phase: 'over', outcome: 'collapsed' });
      expect(h.save.run!.haul.coins + h.save.run!.lost!.coins).toBe(haul.coins);
    }
  });

  it('pays each depth milestone once, with its hammer', () => {
    const { h, dig } = make();
    clearTo(dig, 15);
    expect(h.hammers).toEqual(['drill', 'ember', 'starfall']);
    expect(h.events.filter((e) => e.type === 'milestone')).toHaveLength(3);
    expect(h.save.milestones).toEqual([5, 10, 15]);
    expect(h.gems).toBe(235);
    dig.bank();
    dig.close();
    clearTo(dig, 5);
    expect(h.events.filter((e) => e.type === 'milestone')).toHaveLength(3);
  });

  it('puts a different trick on each boss', () => {
    expect([5, 10, 15, 20].map((f) => D.bossFor(f)!.id)).toEqual(['shifter', 'shell', 'tremor', 'shifter']);
    const { h, dig } = make();
    clearTo(dig, 4);
    dig.descend();
    expect(dig.view().boss!.id).toBe('shifter');
    const before = dig.view().zones.good[0];
    for (let i = 0; i < 10; i++) dig.tick(0.05);
    expect(dig.view().zones.good[0]).not.toBe(before);
    expect(h.save.run!.boss).toBe(true);
    const shell = make();
    clearTo(shell.dig, 9);
    shell.dig.descend();
    shell.h.save.run!.relics = [];
    shell.dig.tick(0.05);
    hit(shell.dig, 'good');
    expect(shell.h.events.at(-1)).toMatchObject({ damage: 4 }); // 10 x 0.35
  });

  it('lets relics combine', () => {
    const run = (relics: string[]) => {
      const { h, dig } = make();
      clearTo(dig, 3);
      dig.descend();
      h.save.run!.relics = relics;
      h.save.run!.rockHp = h.save.run!.rockMaxHp = 10_000;
      for (let i = 0; i < 4; i++) {
        dig.tick(0.05);
        hit(dig);
      }
      return 10_000 - h.save.run!.rockHp;
    };
    expect(run([])).toBe(22 + 24 + 26 + 28);
    expect(run(['powder', 'echo'])).toBeGreaterThan(run(['powder']) + run(['echo']) - run([]));
  });

  it('spends Second Wind once', () => {
    const { h, dig } = make();
    dig.start();
    h.save.run!.relics = ['wind'];
    for (let i = 0; i < 3; i++) { dig.tick(0.05); hit(dig, 'miss'); }
    expect(h.save.run).toMatchObject({ stability: 1, phase: 'floor', spent: ['wind'] });
    dig.tick(0.05);
    hit(dig, 'miss');
    expect(dig.view().phase).toBe('over');
  });

  it('offers the same relics after a reload, never one already carried', () => {
    expect(offerFor(99, 4, [])).toEqual(offerFor(99, 4, []));
    for (let seed = 0; seed < 200; seed++) expect(offerFor(seed, 6, ['fang', 'vein'])).not.toContain('fang');
  });

  it('sells gear only between runs', () => {
    const { h, dig } = make({ ore: 100 });
    expect(dig.buyGear('picks')).toBe(true);
    expect(h.save).toMatchObject({ ore: 40, gear: { picks: 1 } });
    expect(dig.buyGear('rope')).toBe(false);
    dig.start();
    expect(dig.buyGear('satchel')).toBe(false);
  });
});

describe('the economy of a run', () => {
  it('is worth about 6 cracks banked at floor 6 and 20 at floor 12', () => {
    for (const [floor, lo, hi] of [[6, 5.5, 8], [12, 18, 27]] as const) {
      let total = 0;
      const n = 30;
      for (let seed = 1; seed <= n; seed++) {
        const { h, dig } = make({}, 100, seed * 977);
        clearTo(dig, floor);
        dig.bank();
        total += h.coins / (WORTH * D.CRACK_AVG_START * D.DIG_PAY);
      }
      expect(total / n).toBeGreaterThan(lo);
      expect(total / n).toBeLessThan(hi);
    }
    const sum = (f: number) => Array.from({ length: f }, (_, i) => D.floorCracks(i + 1)).reduce((a, b) => a + b);
    expect(sum(6)).toBeCloseTo(6);
    expect(sum(12)).toBeCloseTo(20);
  });
});

describe('the price of a floor', () => {
  it('banks an early floor 5 for a handful of the cracks this player makes', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { h, dig } = make({}, 41, seed * 31);
      for (let i = 0; i < 40; i++) dig.crack(3);
      clearTo(dig, 5);
      dig.bank();
      const cracks = h.coins / (h.save.crackAvg! * WORTH); // 5 floor-cracks, a tenth over, plus relics
      expect(cracks).toBeGreaterThan(4.5);
      expect(cracks).toBeLessThan(9);
    }
  });

  it('follows the recent average, and one freak rock cannot run away with it', () => {
    const { h, dig } = make();
    for (let i = 0; i < 600; i++) dig.crack(12);
    expect(h.save.crackAvg).toBeCloseTo(12, 0);
    dig.crack(1e9);
    expect(h.save.crackAvg).toBeLessThan(13.5);
  });

  it('averages the real cracks at the bench', () => {
    const h = setup({ totalCracks: 200 });
    for (let i = 0; i < 4; i++) crack(h);
    expect(h.engine.state().dig.crackSamples).toBe(4);
    expect(h.engine.state().dig.crackAvg).toBeGreaterThan(2);
    expect(h.engine.state().dig.crackAvg).toBeLessThan(12);
  });
});

describe('coming back to a floor', () => {
  it('moves the needle off the target and holds it before anything counts', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const { h, dig } = make({}, 100, seed * 13);
      dig.start();
      // stop with the needle on the Perfect zone, then leave and come back
      for (let i = 0; i < 4000; i++) {
        dig.tick(0.004);
        const v = dig.view();
        if (v.needle > v.zones.perfect[0] && v.needle < v.zones.perfect[1] && i > 80) break;
      }
      dig.resume();
      const v = dig.view();
      expect(v.resumeIn).toBeCloseTo(D.RESUME_HOLD);
      expect(v.needle < v.zones.good[0] || v.needle > v.zones.good[1]).toBe(true);
      expect(dig.strike()).toBe(false);
      dig.tick(0.05);
      expect(dig.view().needle).toBe(v.needle);
      expect(h.save.run!.strikes).toBe(0);
    }
  });

  it('does so by itself after a gap, or for a run found on the save', () => {
    const { h, dig } = make();
    dig.start();
    for (let i = 0; i < 20; i++) dig.tick(0.05);
    h.clock += 5000;
    expect(dig.strike()).toBe(false);
    expect(dig.view().resumeIn).toBeGreaterThan(0);
    const reloaded = make({ run: h.save.run }).dig;
    expect(reloaded.strike()).toBe(false);
  });
});

describe('the long game', () => {
  it('pays the deeper milestones', () => {
    const { h, dig } = make({ gear: { picks: 6, lamp: 5, satchel: 0, rope: 3, assay: 0 } });
    clearTo(dig, 30);
    expect(h.save.milestones).toEqual([5, 10, 15, 20, 25, 30]);
    expect(h.hammers).toHaveLength(3);
    expect(dig.view().milestones.every((m) => m.paid)).toBe(true);
  });

  it('keeps selling Assay Scales, dearer each time, for more coins', () => {
    const { h, dig } = make({ ore: 1e9 });
    const prices: number[] = [];
    for (let i = 0; i < 20; i++) {
      prices.push(dig.view().gear.find((g) => g.id === 'assay')!.cost!);
      expect(dig.buyGear('assay')).toBe(true);
    }
    expect([...prices].sort((a, b) => a - b)).toEqual(prices);
    clearTo(dig, 1);
    expect(h.save.run!.haul.coins).toBe(Math.round(0.6 * (1 + 20 * D.ASSAY_STEP) * D.DIG_PAY * D.CRACK_AVG_START * WORTH));
  });

  it('rewards the whole relic collection once', () => {
    const { h, dig } = make({ relicsSeen: D.RELICS.map((r) => r.id).slice(1) });
    clearTo(dig, 1);
    dig.descend();
    while (dig.view().phase === 'floor') hit(dig);
    h.save.run!.offer = [D.RELICS[0]!.id];
    dig.pickRelic(D.RELICS[0]!.id);
    expect(h.events.filter((e) => e.type === 'collection')).toHaveLength(1);
    expect(h.gems).toBe(D.COLLECTION.gems);
    expect(dig.view().collection).toMatchObject({ found: 17, total: 17, paid: true });
  });
});

describe('hammers below', () => {
  it('gives each its perk, fixed for the run', () => {
    const haul = (hammer: EquippedHammer) => {
      const { h, dig } = make();
      h.hammer = hammer;
      clearTo(dig, 1);
      return h.save.run!.haul.coins;
    };
    expect(haul('magnet')).toBeGreaterThan(haul('standard'));
    const { h, dig } = make();
    h.hammer = 'starfall';
    dig.start();
    h.hammer = 'standard';
    expect(h.save.run!.stability).toBe(4);
    expect(dig.view().perk!.hammer).toBe('starfall');
    const guard = make();
    guard.h.hammer = 'guard';
    guard.dig.start();
    hit(guard.dig, 'miss');
    expect(guard.h.save.run!.stability).toBe(3);
  });

  it('has a perk for every hammer', () => {
    for (const id of ['standard', ...ALL_HAMMERS.map((h) => h.id)] as EquippedHammer[]) {
      expect(D.DIG_PERKS[id].text.length).toBeGreaterThan(0);
    }
  });
});

describe('saving the dig', () => {
  it.each([undefined, null, 3, 'x', [], {}])('turns %j into an empty dig', (raw) => {
    expect(sanitizeDig(raw)).toEqual(defaultDig());
  });

  it('gives an old save an empty dig', () => {
    expect(sanitizeSave({ totalCracks: 500 }).dig).toEqual(defaultDig());
  });

  it('cleans a malformed one', () => {
    const s = sanitizeDig({
      lanterns: 99, charge: -4, ore: 'lots', gear: { picks: 40, lamp: 2.9, extra: 1 }, bestFloor: NaN,
      relicsSeen: ['fang', 'fang', 'junk', 4], milestones: [10, 7, 10, '5'], run: { phase: 'idle', floor: 2 },
    });
    expect(s).toEqual({
      ...defaultDig(), lanterns: 5, gear: { picks: 6, lamp: 2, satchel: 0, rope: 0, assay: 0 }, relicsSeen: ['fang'],
      milestones: [10],
    });
    for (const run of [5, {}, { phase: 'floor' }, { phase: 'floor', floor: 3, stability: 0 }]) {
      expect(sanitizeDig({ run }).run).toBeNull();
    }
    const run = sanitizeDig({ run: { phase: 'relic', floor: 5.5, offer: ['junk'], haul: { coins: -1 }, rockHp: 1e30 } }).run!;
    expect(run).toMatchObject({ phase: 'choice', floor: 5, boss: true, offer: [], haul: { coins: 0, gems: 0, ore: 0 } });
    expect(run.rockHp).toBeLessThanOrEqual(run.rockMaxHp);
  });

  it('round-trips a run in every phase', () => {
    const { h, dig } = make();
    const same = () => expect(sanitizeDig(JSON.parse(JSON.stringify(h.save)))).toEqual(h.save);
    dig.start();
    hit(dig);
    same();
    clearTo(dig, 3);
    same();
    dig.bank();
    same();
  });
});

describe('the dig in the engine', () => {
  it('opens for a save already past the unlock and fills from ordinary cracks', () => {
    const h = setup({ totalCracks: 200 });
    expect(h.engine.dig.view()).toMatchObject({ unlocked: true, phase: 'idle' });
    expect(h.engine.state().dig.lanterns).toBe(2);
    crack(h);
    expect(h.engine.state().dig.charge).toBe(1);
  });

  it('pays through the engine, grants the hammer, and keeps a run over a reload', () => {
    const h = setup({ totalCracks: 200 });
    const dig = h.engine.dig as unknown as DigModel;
    clearTo(dig, 5);
    expect(h.engine.state().ownedHammers).toContain('drill');
    expect(h.of('buy-hammer')).toHaveLength(1);
    const run = h.engine.state().dig.run as DigRun;
    h.reload();
    expect(h.engine.state().dig.run).toEqual(run);
    expect(h.engine.state().ownedHammers).toContain('drill');
    const coins = h.engine.state().coins;
    expect(h.engine.dig.bank()).toBe(true);
    expect(h.engine.state().coins).toBe(coins + run.haul.coins);
    expect(h.of('payout').at(-1)).toMatchObject({ source: 'dig', coins: run.haul.coins });
    expect(h.stored().dig.run!.phase).toBe('over');
  });

  it('never sells a dig hammer for gems', () => {
    const h = setup({ gems: 100_000 });
    expect(h.engine.purchaseSpecialHammer('starfall')).toBe(false);
  });

  it('forgets the dig when the save is reset', () => {
    const h = setup({ totalCracks: 200 });
    h.engine.dig.start();
    h.engine.resetSave();
    expect(h.engine.state().dig).toEqual(defaultDig());
  });
});
