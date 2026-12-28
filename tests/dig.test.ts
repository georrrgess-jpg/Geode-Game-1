/** The Deep Dig: the rules of the mine, its economy, its saving and its place in the engine. */
import { describe, expect, it } from 'vitest';
import * as D from '../src/dig/data';
import { createDig, defaultDig, makeFloor, offerFor, sanitizeDig, type DigModel } from '../src/dig/model';
import type { DigCell, DigController, DigEvent, DigRun, DigSave } from '../src/dig/types';
import { ALL_HAMMERS } from '../src/data/catalog';
import { sanitizeSave } from '../src/save/storage';
import type { EquippedHammer } from '../src/shared/types';
import { botStep } from './digBot';
import { crack, setup } from './harness';

const WORTH = 1000;

function make(patch: Partial<DigSave> = {}, cracks = 100, seed = 7) {
  let s = seed;
  const h = {
    save: { ...defaultDig(), opened: true, lanterns: 5, ...patch } as DigSave,
    cracks, hammer: 'standard' as EquippedHammer, coins: 0, gems: 0, xp: 0, hammers: [] as string[], saves: 0,
    events: [] as DigEvent[],
  };
  const dig = createDig({
    data: () => h.save,
    totalCracks: () => h.cracks,
    crackWorth: () => WORTH,
    rng: () => (s = (s * 16807) % 2147483647) / 2147483647,
    pay: (c, g) => { h.coins += c; h.gems += g; },
    grantHammer: (id) => { if (!h.hammers.includes(id)) h.hammers.push(id); },
    grantXp: (xp) => { h.xp += xp; },
    save: () => { h.saves++; },
    equippedHammer: () => h.hammer,
  });
  dig.on((e) => h.events.push(e));
  return { h, dig };
}

const of = <T extends DigEvent['type']>(events: DigEvent[], type: T) =>
  events.filter((e): e is Extract<DigEvent, { type: T }> => e.type === type);

/** A floor of one-hit soil with nothing in it but the stairs, so each rule can be set up by hand. */
function bare(run: DigRun, put: Record<number, Partial<DigCell>> = {}): void {
  run.cells = Array.from({ length: D.CELLS }, (_, i): DigCell => ({ k: 0, hp: 1, q: 0.99, ...put[i] }));
  if (!run.cells.some((c) => c.f === 'stairs')) run.cells[D.CELLS - 1]!.f = 'stairs';
  run.boss = null;
  run.fresh = false;
}

/** Play with a bot down to `floor`, leaving the run with its stairs found. Swings never run out. */
function clearTo(dig: DigController, floor: number): void {
  if (!dig.view().save.run) expect(dig.start()).toBe(true);
  for (let i = 0; i < 20_000; i++) {
    const v = dig.view();
    const run = v.save.run!;
    if (v.phase === 'relic') dig.pickRelic(run.offer[0]!);
    else if (v.stairs !== null) {
      if (run.floor >= floor) return;
      dig.descend();
    } else {
      run.swings = 99;
      expect(botStep(dig, { rng: () => 0.5 })).not.toBeNull();
    }
  }
  throw new Error(`never reached floor ${floor}`);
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

  it('spends one a dig and starts no second dig over a live one', () => {
    const { h, dig } = make({ lanterns: 1 });
    expect(dig.start()).toBe(true);
    expect(h.save).toMatchObject({ lanterns: 0, runs: 1 });
    expect(h.save.run).toMatchObject({ floor: 1, swings: D.START_SWINGS, phase: 'floor' });
    expect(dig.start()).toBe(false);
  });
});

describe('a floor', () => {
  it('always holds one way down, deep enough to be a search', () => {
    for (let seed = 1; seed <= 300; seed++) {
      for (const floor of [1, 2, 3, 7, 14]) {
        const { cells } = makeFloor(seed * 2654435761, floor);
        const stairs = cells.map((c, i) => (c.f === 'stairs' ? i : -1)).filter((i) => i >= 0);
        expect(stairs).toHaveLength(1);
        expect(D.rowOf(stairs[0]!)).toBeGreaterThanOrEqual(floor >= 3 ? 3 : 2);
        expect(cells.filter((c) => c.f === 'chest')).toHaveLength(floor % 2 === 0 ? 1 : 0);
        expect(cells.every((c) => c.hp === c.k + 1)).toBe(true);
      }
    }
  });

  it('spends a swing a tap, only on blocks a way leads to', () => {
    const { h, dig } = make();
    dig.start();
    const run = h.save.run!;
    bare(run, { 2: { k: 1, hp: 2 } });
    expect(dig.view().cells.filter((c) => c.reach).map((_, i) => i)).toHaveLength(D.COLS);
    expect(dig.mine(12)).toBe(false);
    expect(dig.mine(-1)).toBe(false);
    expect(dig.mine(2.5)).toBe(false);
    expect(run.swings).toBe(D.START_SWINGS);
    dig.mine(0);
    expect(dig.view().cells[D.COLS]!.reach).toBe(true);
    expect(dig.mine(0), 'already dug').toBe(false);
    dig.mine(2);
    expect(run.swings).toBe(D.START_SWINGS - 2);
    expect(of(h.events, 'swing').at(-1)).toMatchObject({ cell: 2 });
  });

  it('pays finds into an unbanked haul, more for a chain and a cleared vein', () => {
    const { h, dig } = make();
    dig.start();
    bare(h.save.run!, {
      0: { f: 'crystal', v: 1, t: 2 }, 1: { f: 'crystal', v: 1, t: 2 }, 2: { f: 'ore' }, 3: { f: 'gem' }, 4: { f: 'swings' },
    });
    for (const i of [0, 1, 2, 3, 4]) dig.mine(i);
    const breaks = of(h.events, 'break');
    expect(breaks.map((e) => e.chain)).toEqual([1, 2, 3, 4, 5]);
    expect(breaks[1]!.coins).toBeGreaterThan(breaks[0]!.coins);
    expect(of(h.events, 'vein')).toHaveLength(1);
    expect(h.save.run!.haul).toMatchObject({ gems: 1, ore: 1 });
    expect(h.save.run!.haul.coins).toBe(breaks[0]!.coins + breaks[1]!.coins + of(h.events, 'vein')[0]!.coins);
    expect(h.save.run!.swings).toBe(D.START_SWINGS - 5 + D.FLASK_SWINGS);
    expect([h.coins, h.gems, h.save.ore]).toEqual([0, 0, 0]);
  });

  it('blows a square open with dynamite, and gas eats swings', () => {
    const { h, dig } = make();
    dig.start();
    bare(h.save.run!, { 1: { f: 'tnt' }, 3: { f: 'gas' }, 6: { f: 'coins' } });
    dig.mine(1);
    expect(of(h.events, 'blast')).toHaveLength(1);
    expect([0, 1, 2, 5, 6, 7].every((i) => h.save.run!.cells[i]!.hp === 0)).toBe(true);
    expect(h.save.run!.haul.coins).toBeGreaterThan(0);
    const before = h.save.run!.swings;
    dig.mine(3);
    expect(h.save.run!.swings).toBe(before - 1 - D.GAS_SWINGS);
  });

  it('breathes cold air next to the stairs, and offers the way out once they are found', () => {
    const { h, dig } = make();
    dig.start();
    bare(h.save.run!, { 6: { f: 'stairs' } });
    expect(dig.bank()).toBe(false);
    expect(dig.descend()).toBe(false);
    dig.mine(1);
    expect(of(h.events, 'draught')).toHaveLength(1);
    expect(dig.view().cells[1]!.draught).toBe(true);
    dig.mine(6);
    expect(dig.view().stairs).toBe(6);
    expect(h.save.bestFloor).toBe(1);
    expect(h.xp).toBe(D.floorXp(1));
  });
});

describe('the end of a dig', () => {
  it('banks the whole haul once', () => {
    const { h, dig } = make();
    clearTo(dig, 3);
    const haul = h.save.run!.haul;
    expect(haul.coins).toBeGreaterThan(0);
    expect(dig.bank()).toBe(true);
    expect([h.coins, h.gems, h.save.ore]).toEqual([haul.coins, haul.gems, haul.ore]);
    expect(dig.view().phase).toBe('over');
    expect(dig.bank()).toBe(false);
    expect(dig.close()).toBe(true);
    expect(dig.view().phase).toBe('idle');
  });

  it('caves in when the swings run out, keeping only the satchel share', () => {
    for (const [satchel, share] of [[0, 0.25], [5, 0.75]] as const) {
      const { h, dig } = make({ gear: { picks: 0, lamp: 0, satchel, rope: 0, assay: 0 } });
      dig.start();
      const run = h.save.run!;
      bare(run);
      run.haul = { coins: 1000, gems: 8, ore: 20 };
      run.swings = 1;
      dig.mine(0);
      expect(h.coins).toBe(Math.floor(1000 * share));
      expect(h.save.run).toMatchObject({ phase: 'over', outcome: 'collapsed' });
      expect(h.save.run!.haul.coins + h.save.run!.lost!.coins).toBe(1000);
      expect(h.events.at(-1)!.type).toBe('collapse');
    }
  });

  it('does not cave in once the stairs are found, even on the last swing', () => {
    const { h, dig } = make();
    dig.start();
    bare(h.save.run!, { 0: { f: 'stairs' } });
    h.save.run!.swings = 1;
    dig.mine(0);
    expect(h.save.run!.phase).toBe('floor');
    expect(dig.view().cells.some((c) => c.reach)).toBe(false);
    expect(dig.bank()).toBe(true);
  });

  it('goes a floor deeper with a few more swings', () => {
    const { h, dig } = make();
    clearTo(dig, 1);
    const swings = h.save.run!.swings;
    expect(dig.descend()).toBe(true);
    expect(h.save.run).toMatchObject({ floor: 2, swings: swings + D.DESCEND_SWINGS, chain: 0 });
    expect(dig.view().stairs).toBeNull();
  });
});

describe('bosses', () => {
  const boss = (floor: number) => {
    const t = make({}, 100, 11);
    clearTo(t.dig, floor - 1);
    t.h.save.run!.relics = [];
    t.dig.descend();
    const run = t.h.save.run!;
    // open the row above the creature, so it can be reached; no Power Swings in the sums
    for (const i of [6, 7, 8]) run.cells[i]!.hp = 0;
    run.swings = 99;
    const hit = (cell: number): number => {
      for (;;) {
        const before = run.boss!.hp;
        const n = t.h.events.length;
        const hp = run.boss!.cracked.slice();
        expect(t.dig.mine(cell)).toBe(true);
        const swing = of(t.h.events.slice(n), 'swing')[0]!;
        if (!swing.power) return before - run.boss!.hp;
        run.boss!.hp = before;
        run.boss!.cracked = hp;
        run.boss!.beat--;
      }
    };
    return { ...t, run, hit };
  };

  it('puts one creature on every fifth floor, each with its own trick', () => {
    expect([5, 10, 15, 20, 25].map((f) => D.bossFor(f)!.id)).toEqual(['drifter', 'shell', 'tremor', 'eye', 'drifter']);
    expect(dig5().dig.view().boss).toMatchObject({ id: 'drifter', hp: D.bossHp(5), reach: true });
    function dig5() { return boss(5); }
  });

  it('pays triple for the glowing spot, a second blow on a plate, and an open eye', () => {
    const drifter = boss(5);
    const weak = drifter.run.boss!.weak;
    const other = D.BOSS_CELLS.find((c) => c !== weak && c !== D.BOSS_HEART)!;
    expect(drifter.hit(other)).toBe(D.BOSS_HIT);
    expect(drifter.hit(drifter.run.boss!.weak)).toBe(D.BOSS_HIT * D.BOSS_STRONG);
    const shell = boss(10);
    expect(shell.hit(11)).toBe(D.BOSS_HIT);
    expect(shell.hit(11)).toBe(D.BOSS_HIT * D.BOSS_STRONG);
    const eye = boss(20);
    expect(eye.dig.view().boss!.eyeOpen).toBe(true);
    expect(eye.hit(11)).toBe(D.BOSS_HIT * D.BOSS_STRONG);
    expect(eye.dig.view().boss!.eyeOpen).toBe(false);
    expect(eye.hit(11)).toBe(1);
  });

  it('drops rubble back into the pit on every third swing', () => {
    const t = boss(15);
    for (let i = 0; i < D.QUAKE_EVERY; i++) t.hit(11);
    expect(of(t.h.events, 'boss-quake')).toHaveLength(1);
  });

  it('leaves the stairs, the loot and a relic behind, and counts the kill for the vault', () => {
    const t = boss(5);
    t.run.boss!.hp = 1;
    const gems = t.run.haul.gems;
    t.dig.mine(11);
    expect(of(t.h.events, 'boss-down')).toHaveLength(1);
    expect(t.h.save.bossKills).toBe(1);
    expect(t.run.haul.gems).toBeGreaterThan(gems);
    expect(t.run.phase).toBe('relic');
    t.dig.pickRelic(t.run.offer[0]!);
    expect(t.dig.view().stairs).toBe(D.BOSS_HEART);
    expect(t.h.save.milestones).toContain(5);
    expect(t.h.hammers).toEqual(['drill']);
  });
});

describe('relics and gear', () => {
  it('offers three relics from a chest and waits for the choice', () => {
    const { h, dig } = make();
    dig.start();
    bare(h.save.run!, { 0: { f: 'chest' } });
    dig.mine(0);
    const offer = h.save.run!.offer;
    expect(dig.view().phase).toBe('relic');
    expect(new Set(offer).size).toBe(3);
    expect(dig.mine(1)).toBe(false);
    expect(dig.pickRelic('nothing')).toBe(false);
    expect(dig.pickRelic(offer[1]!)).toBe(true);
    expect(h.save.relicsSeen).toEqual([offer[1]]);
  });

  it('offers the same relics after a reload, never one already carried', () => {
    expect(offerFor(99, 4, [])).toEqual(offerFor(99, 4, []));
    for (let seed = 0; seed < 200; seed++) expect(offerFor(seed, 6, ['fang', 'vein'])).not.toContain('fang');
  });

  it('spends Second Wind once', () => {
    const { h, dig } = make();
    dig.start();
    bare(h.save.run!);
    h.save.run!.relics = ['wind'];
    h.save.run!.swings = 1;
    dig.mine(0);
    expect(h.save.run).toMatchObject({ swings: D.WIND_SWINGS, phase: 'floor', spent: ['wind'] });
    h.save.run!.swings = 1;
    dig.mine(1);
    expect(dig.view().phase).toBe('over');
  });

  it('rewards the whole relic collection once', () => {
    const { h, dig } = make({ relicsSeen: D.RELICS.map((r) => r.id).slice(1) });
    dig.start();
    bare(h.save.run!, { 0: { f: 'chest' } });
    dig.mine(0);
    h.save.run!.offer = [D.RELICS[0]!.id];
    dig.pickRelic(D.RELICS[0]!.id);
    expect(of(h.events, 'collection')).toHaveLength(1);
    expect(h.gems).toBe(D.COLLECTION.gems);
    expect(dig.view().collection).toMatchObject({ found: 17, total: 17, paid: true });
  });

  it('sells gear only between digs, and Assay Scales for ever', () => {
    const { h, dig } = make({ ore: 1e9 });
    expect(dig.buyGear('picks')).toBe(true);
    const prices: number[] = [];
    for (let i = 0; i < 20; i++) {
      prices.push(dig.view().gear.find((g) => g.id === 'assay')!.cost!);
      expect(dig.buyGear('assay')).toBe(true);
    }
    expect([...prices].sort((a, b) => a - b)).toEqual(prices);
    for (let i = 0; i < 3; i++) dig.buyGear('rope');
    expect(dig.buyGear('rope')).toBe(false);
    dig.start();
    expect(h.save.run!.swings).toBe(D.START_SWINGS + 3 * D.ROPE_SWINGS);
    expect(dig.buyGear('satchel')).toBe(false);
  });

  it('gives each hammer its perk, fixed for the dig', () => {
    const coins = (hammer: EquippedHammer) => {
      const { h, dig } = make();
      h.hammer = hammer;
      dig.start();
      bare(h.save.run!, { 0: { f: 'coins' } });
      dig.mine(0);
      return h.save.run!.haul.coins;
    };
    expect(coins('magnet')).toBeGreaterThan(coins('standard'));
    const { h, dig } = make();
    h.hammer = 'starfall';
    dig.start();
    h.hammer = 'standard';
    expect(h.save.run!.swings).toBe(D.START_SWINGS + D.DIG_PERKS.starfall.swings!);
    expect(dig.view().perk.hammer).toBe('starfall');
    const guard = make();
    guard.h.hammer = 'guard';
    guard.dig.start();
    bare(guard.h.save.run!, { 0: { f: 'gas' } });
    guard.dig.mine(0);
    expect(guard.h.save.run!.swings).toBe(D.START_SWINGS - 1);
    for (const id of ['standard', ...ALL_HAMMERS.map((x) => x.id)] as EquippedHammer[]) {
      expect(D.DIG_PERKS[id].text.length).toBeGreaterThan(0);
    }
  });
});

describe('the long game', () => {
  it('pays each depth milestone once, with its hammer', () => {
    const { h, dig } = make();
    clearTo(dig, 15);
    expect(h.hammers).toEqual(['drill', 'ember', 'starfall']);
    expect(of(h.events, 'milestone')).toHaveLength(3);
    expect(h.save.milestones).toEqual([5, 10, 15]);
    expect(h.gems).toBe(235);
    dig.bank();
    dig.close();
    clearTo(dig, 5);
    expect(of(h.events, 'milestone')).toHaveLength(3);
  });

  it('follows the recent average rock, and one freak cannot run away with it', () => {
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
    for (const run of [5, {}, { phase: 'floor' }, { phase: 'over', floor: 3 }]) {
      expect(sanitizeDig({ run }).run).toBeNull();
    }
  });

  it('round-trips a dig in every phase', () => {
    const { h, dig } = make();
    const same = () => expect(sanitizeDig(JSON.parse(JSON.stringify(h.save)))).toEqual(h.save);
    dig.start();
    dig.mine(0);
    same();
    clearTo(dig, 3);
    same();
    dig.bank();
    same();
    dig.close();
    clearTo(dig, 4);
    dig.descend();
    same();
    h.save.run!.boss!.cracked = [11];
    same();
  });

  it('never rerolls after a reload', () => {
    const play = (reload: boolean) => {
      let t = make({}, 100, 5);
      clearTo(t.dig, 4);
      if (reload) t = make(sanitizeDig(JSON.parse(JSON.stringify(t.h.save))), 100, 999);
      t.dig.descend();
      for (let i = 0; i < 40; i++) if (botStep(t.dig, { rng: () => 0.5 }) === null) break;
      return t.h.save.run;
    };
    expect(play(true)).toEqual(play(false));
  });

  it('banks a dig left over from the old needle mode, whole and only once', () => {
    const old = {
      phase: 'choice', floor: 7, stability: 2, rockHp: 3, rockMaxHp: 90, strikes: 12,
      haul: { coins: 5000, gems: 12, ore: 40 },
    };
    const clean = sanitizeDig({ opened: true, ore: 5, run: old });
    expect(clean.run).toMatchObject({ legacy: true, haul: old.haul });
    // still waiting to be paid if the game closes before it is
    expect(sanitizeDig(JSON.parse(JSON.stringify(clean))).run).toMatchObject({ legacy: true, haul: old.haul });
    const { h, dig } = make(clean);
    expect(dig.view().phase).toBe('idle');
    dig.sync();
    dig.sync();
    expect([h.coins, h.gems, h.save.ore]).toEqual([5000, 12, 45]);
    expect(h.save.run).toBeNull();
    expect(h.save.returned).toEqual(old.haul);
    dig.seenReturn();
    expect(h.save.returned).toBeUndefined();
    // an old dig that had already ended has nothing left to pay
    expect(sanitizeDig({ run: { ...old, phase: 'over' } }).run).toBeNull();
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

  it('pays through the engine, grants the hammer and vault keys, and keeps a dig over a reload', () => {
    const h = setup({ totalCracks: 200 });
    const keys = h.engine.state().vault.keys;
    clearTo(h.engine.dig, 5);
    expect(h.engine.state().ownedHammers).toContain('drill');
    expect(h.of('buy-hammer')).toHaveLength(1);
    expect(h.of('vault-keys').filter((e) => e.source === 'boss')).toHaveLength(1);
    expect(h.engine.state().vault.keys).toBe(keys + 1);
    expect(h.engine.state().dig.run!.bossKeys).toBe(1);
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

  it('pays an old needle dig on loading', () => {
    const run = { phase: 'floor', floor: 3, stability: 3, haul: { coins: 700, gems: 2, ore: 9 } };
    const h = setup({ totalCracks: 200, dig: { ...defaultDig(), opened: true, run: run as unknown as DigRun } });
    expect(h.engine.state().coins).toBe(700);
    expect(h.engine.state().dig).toMatchObject({ run: null, ore: 9, returned: run.haul });
  });

  it('never sells a dig hammer for gems', () => {
    const h = setup({ gems: 100_000 });
    expect(h.engine.purchaseSpecialHammer('starfall')).toBe(false);
  });

  it('starts at floor 6 after three wins on floor 5, through the engine too', () => {
    const h = setup({ totalCracks: 200 });
    const dig = h.engine.dig;
    (h.engine.state().dig as DigSave).lanterns = 5;
    for (let win = 1; win <= 3; win++) {
      expect(dig.view().carts).toEqual([]);
      expect(dig.start(6)).toBe(false);
      expect(dig.start()).toBe(true);
      clearTo(dig, 5);
      expect(h.engine.state().dig.fiveWins).toBe(win);
      dig.bank();
    }
    expect(dig.view().carts).toEqual([6]);
    expect(dig.start(6)).toBe(true);
    expect(dig.view().save.run!.floor).toBe(6);
    // whoever had the stop before version 8 keeps it
    expect(sanitizeDig({ bestFloor: 5 }).fiveWins).toBe(3);
    expect(sanitizeDig({ bestFloor: 4 }).fiveWins).toBe(0);
  });

  it('pays no more for a dig from floor 6 than for one from the top', () => {
    const pay = (from: number): { coins: number; gems: number } => {
      let coins = 0;
      let gems = 0;
      const n = 250;
      for (let i = 1; i <= n; i++) {
        let s = i;
        const { h, dig } = make({ bestFloor: 5, fiveWins: 3, milestones: D.MILESTONES.map((m) => m.floor), gear: { ...defaultDig().gear, picks: 3, rope: 2 } }, 100, i * 131);
        expect(dig.start(from)).toBe(true);
        while (botStep(dig, { rng: () => (s = (s * 48271) % 2147483647) / 2147483647 }) !== null);
        coins += h.coins / WORTH / n;
        gems += h.gems / n;
      }
      return { coins, gems };
    };
    const [top, cart] = [pay(1), pay(6)];
    expect(cart.coins).toBeLessThanOrEqual(top.coins * 1.1);
    expect(cart.gems).toBeLessThanOrEqual(top.gems * 1.1);
  });

  it('forgets the dig when the save is reset', () => {
    const h = setup({ totalCracks: 200 });
    h.engine.dig.start();
    h.engine.resetSave();
    expect(h.engine.state().dig).toEqual(defaultDig());
  });

  it('lets the bot play a model to the end without sticking', () => {
    for (let seed = 1; seed <= 40; seed++) {
      let s = seed;
      const rng = () => (s = (s * 48271) % 2147483647) / 2147483647;
      const { h, dig } = make({}, 100, seed * 131);
      (dig as DigModel).start();
      let steps = 0;
      while (botStep(dig, { rng }) !== null) expect(++steps).toBeLessThan(4000);
      expect(h.save.run!.phase).toBe('over');
    }
  });
});
