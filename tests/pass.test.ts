import { describe, expect, it } from 'vitest';
import {
  daysLeftOn, isBig, PASS_LEVELS, PASS_OPEN_LEVEL, passRewards, QUEST_XP, QUESTS, questsFor, SEASON_DAYS, SEASON_NAMES, seasonName, SEASON_START, seasonOf, XP,
  XP_PER_LEVEL,
} from '../src/pass/data';
import { createPass, mergePrizes, type PassModel } from '../src/pass/model';
import { defaultPass, sanitizePass } from '../src/pass/save';
import type { PassSave, PassSystem } from '../src/pass/types';
import type { GameEvent, Reward } from '../src/shared/types';
import { DAY, setup, T0 } from './harness';

const DATE = '2026-12-25';
const claimedGoal: GameEvent = { type: 'goal-claimed', slot: 0, rewards: [] };

interface Bench {
  pass: PassModel;
  save: PassSave;
  day: string;
  open: boolean;
  has: Set<PassSystem>;
  events: GameEvent[];
  paid: Array<{ level: number; rewards: Reward[] }>;
}

/** The model alone, on a save and a day of our choosing. */
function bench(save: Partial<PassSave> = {}, day = DATE): Bench {
  const b: Bench = {
    save: { ...defaultPass(), ...save }, day, open: true, has: new Set(), events: [], paid: [], pass: undefined as unknown as PassModel,
  };
  b.pass = createPass({
    data: () => b.save,
    open: () => b.open,
    today: () => b.day,
    has: (s) => b.has.has(s),
    emit: (e) => b.events.push(e),
    pay: (level, rewards) => {
      b.paid.push({ level, rewards });
      return rewards;
    },
    save: () => {},
  });
  b.pass.sync();
  return b;
}
const later = (day: string, days: number): string => new Date(Date.parse(day) + days * DAY).toISOString().slice(0, 10);

describe('pass tables', () => {
  it('has twenty small prizes, a bigger one on every fifth level, and a key on every fifth level after', () => {
    for (let l = 1; l <= PASS_LEVELS; l++) {
      const prizes = passRewards(l);
      expect(prizes.length, `level ${l}`).toBe(isBig(l) ? 2 : 1);
      for (const r of prizes) {
        if (r.kind === 'gems') expect(r.amount).toBeLessThanOrEqual(isBig(l) ? 25 : 10);
        if (r.kind === 'keys') expect(r.amount).toBe({ 5: 1, 10: 2, 20: 4 }[l]);
        if (!isBig(l) && r.kind !== 'gems' && r.kind !== 'boost') expect(r.amount).toBe(1);
      }
    }
    expect(passRewards(PASS_LEVELS + 1)).toEqual([{ kind: 'gems', amount: 5 }]);
    expect(passRewards(PASS_LEVELS + 5)).toEqual([{ kind: 'keys', amount: 1 }]);
  });

  it('counts seasons of 28 local days', () => {
    expect(seasonOf(SEASON_START)).toBe(0);
    expect(daysLeftOn(SEASON_START)).toBe(SEASON_DAYS);
    expect(seasonOf(later(SEASON_START, 27))).toBe(0);
    expect(daysLeftOn(later(SEASON_START, 27))).toBe(1);
    expect(seasonOf(later(SEASON_START, 28))).toBe(1);
    expect(seasonOf('2025-06-15')).toBe(0);
    expect(daysLeftOn('2025-06-15')).toBeGreaterThan(0);
  });

  it('draws the same three quests for a date, and never one from a closed system', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const day = later(SEASON_START, i);
      const closed = questsFor(day, () => false);
      expect(closed.map((q) => q.step)).toEqual([0, 1, 2]);
      expect(closed.every((q) => !q.needs)).toBe(true);
      expect(questsFor(day, () => false).map((q) => q.id)).toEqual(closed.map((q) => q.id));
      questsFor(day, () => true).forEach((q) => seen.add(q.id));
    }
    expect(seen.size).toBe(QUESTS.length);
  });
});

describe('pass model', () => {
  it('takes xp from each source once', () => {
    const b = bench();
    const add = (e: GameEvent): number => {
      const before = b.save.xp;
      b.pass.hear(e);
      return b.save.xp - before;
    };
    const won = { type: 'titan-result' as const, tier: 1, rank: 1 as const, medal: 1 as const, score: 1, rewards: [] };
    expect(add(claimedGoal)).toBe(XP.goal);
    expect(add({ type: 'unlock-tier', tier: 2 })).toBe(XP.place);
    expect(add({ ...won, won: true, newMedal: true })).toBe(XP.titan);
    expect(add({ ...won, won: true, newMedal: false })).toBe(0);
    b.pass.boss();
    expect(b.save.xp).toBe(XP.goal + XP.place + XP.titan + XP.boss);
  });

  it('gives nothing while it is closed', () => {
    const b = bench({ xp: 0 });
    b.open = false;
    b.pass.hear(claimedGoal);
    b.pass.boss();
    expect(b.save.xp).toBe(0);
    b.save.xp = 500;
    expect(b.pass.waiting()).toBe(0);
    expect(b.pass.claim(1)).toBeNull();
    expect(b.pass.claimAll()).toBeNull();
  });

  it('keeps a finished quest until it is collected, and pays it once', () => {
    const daily = [{ id: 'chest', progress: 0, claimed: false }, { id: 'streak', progress: 0, claimed: false }, { id: 'boss', progress: 0, claimed: false }];
    const b = bench({ season: seasonOf(DATE), day: DATE, daily });
    const open: GameEvent = { type: 'chest-opened', rewards: [] };
    b.pass.hear(open);
    b.pass.hear(open);
    expect(b.save.xp).toBe(0);
    expect(b.pass.view().quests[0]).toMatchObject({ ready: true, done: false });
    expect(b.pass.collect('chest')).toBe(QUEST_XP[0]);
    expect(b.pass.collect('chest')).toBe(0);
    expect(b.pass.collect('streak')).toBe(0);
    expect(b.pass.view().quests[0]).toMatchObject({ ready: false, done: true });
    expect(b.save.xp).toBe(QUEST_XP[0]);
    const hit = (streak: number): GameEvent => ({ type: 'impact', grade: 'PERFECT', hit: 1, hitsNeeded: 1, streak, isAuto: false, isMega: false });
    b.pass.hear(hit(6));
    b.pass.hear(hit(3));
    expect(b.pass.view().quests[1]!.progress).toBe(6);
    b.pass.hear(hit(12));
    b.pass.collect('streak');
    expect(b.save.xp).toBe(QUEST_XP[0] + QUEST_XP[1]);
    b.pass.boss();
    b.pass.collect('boss');
    expect(b.save.xp).toBe(QUEST_XP[0] + QUEST_XP[1] + QUEST_XP[2] + XP.boss);
    expect(b.pass.view().quests.every((q) => q.done)).toBe(true);
  });

  it('pays a finished quest nobody collected as the day turns', () => {
    const daily = [{ id: 'chest', progress: 1, claimed: false }, { id: 'streak', progress: 3, claimed: false }, { id: 'boss', progress: 0, claimed: false }];
    const b = bench({ season: seasonOf(DATE), day: DATE, daily });
    expect(b.save.xp).toBe(0);
    b.day = later(DATE, 1);
    b.pass.sync();
    expect(b.save.xp).toBe(QUEST_XP[0]);
    expect(b.save.day).toBe(b.day);
  });

  it('gives every season a name of its own, and the same one again', () => {
    const names = SEASON_NAMES.map((_, i) => seasonName(i));
    expect(new Set(names).size).toBe(SEASON_NAMES.length);
    for (const n of names) expect(n.length).toBeLessThanOrEqual(18);
    expect(seasonName(SEASON_NAMES.length)).toBe(names[0]);
  });

  it('pays a level once, and claims the rest as one hand', () => {
    const b = bench({ xp: 5.6 * XP_PER_LEVEL });
    expect(b.pass.waiting()).toBe(5);
    expect(b.pass.claim(6)).toBeNull();
    expect(b.pass.claim(0)).toBeNull();
    expect(b.pass.claim(2)).toEqual([{ kind: 'boost', amount: 20 }]);
    expect(b.pass.claim(2)).toBeNull();
    expect(b.pass.claimAll()).toEqual(mergePrizes([1, 3, 4, 5].flatMap((l) => passRewards(l))));
    expect(b.pass.claimAll()).toBeNull();
    expect(b.pass.waiting()).toBe(0);
    expect(b.save.claimed).toEqual([1, 2, 3, 4, 5]);
  });

  it('keeps paying past the last tile', () => {
    const b = bench({ xp: 25.5 * XP_PER_LEVEL, claimed: Array.from({ length: PASS_LEVELS }, (_, i) => i + 1) });
    expect(b.pass.view().extra).toBe(5);
    expect(b.pass.claimAll()).toEqual([{ kind: 'gems', amount: 20 }, { kind: 'keys', amount: 1 }]);
    expect(b.pass.view().extra).toBe(0);
  });

  it('pays what was left at the end of a season, then starts again', () => {
    const b = bench({ season: seasonOf(DATE), xp: 3.2 * XP_PER_LEVEL, claimed: [1] });
    b.day = later(DATE, SEASON_DAYS);
    b.pass.sync();
    const owed = mergePrizes([2, 3].flatMap((l) => passRewards(l)));
    expect(b.paid).toEqual([{ level: 0, rewards: owed }]);
    expect(b.save).toMatchObject({ season: seasonOf(DATE) + 1, xp: 0, claimed: [] });
    expect(b.pass.view().paid).toEqual(owed);
    b.pass.seenPaid();
    expect(b.pass.view().paid).toEqual([]);
    b.pass.sync();
    expect(b.paid.length).toBe(1);
  });

  it('never pays twice when the clock is set back and forth', () => {
    const b = bench({ season: seasonOf(DATE), xp: 3.2 * XP_PER_LEVEL, claimed: [1] });
    for (const days of [SEASON_DAYS, 0, SEASON_DAYS, -SEASON_DAYS, SEASON_DAYS]) {
      b.day = later(DATE, days);
      b.pass.sync();
    }
    expect(b.paid.length).toBe(1);
    expect(b.save.xp).toBe(0);
  });

  it('keeps the quests of the day through a small step back of the clock', () => {
    const b = bench();
    b.save.daily[0]!.progress = 1;
    b.day = later(DATE, -1);
    b.pass.sync();
    expect(b.save.day).toBe(DATE);
    expect(b.save.daily[0]!.progress).toBe(1);
    b.day = later(DATE, 1);
    b.pass.sync();
    expect(b.save.daily[0]!.progress).toBe(0);
  });
});

describe('pass in the game', () => {
  it('stays closed for a young workshop and opens with its level', () => {
    const young = setup({ artisanLevel: PASS_OPEN_LEVEL - 1 });
    young.step(1);
    expect(young.engine.pass.view().open).toBe(false);
    const h = setup({ artisanLevel: PASS_OPEN_LEVEL });
    h.step(1);
    const v = h.engine.pass.view();
    expect(v.open).toBe(true);
    expect(v.quests.length).toBe(3);
    expect(v.level).toBe(0);
  });

  it('hands a prize over on a claim, saved, and only once', () => {
    const h = setup({ artisanLevel: 9, gems: 0, pass: { ...defaultPass(), season: 0, xp: 390 } });
    h.step(1);
    expect(h.engine.pass.waiting()).toBe(1);
    expect(h.engine.state().gems).toBe(0);
    expect(h.engine.pass.claim(1)).toEqual([{ kind: 'gems', amount: 3 }]);
    expect(h.engine.state().gems).toBe(3);
    expect(h.stored().pass.claimed).toEqual([1]);
    expect(h.of('pass-claimed')).toEqual([{ type: 'pass-claimed', level: 1, rewards: [{ kind: 'gems', amount: 3 }] }]);
    h.reload();
    h.step(1);
    expect(h.engine.pass.claim(1)).toBeNull();
    expect(h.engine.state().gems).toBe(3);
  });

  it('pays the keys of a prize into the vault', () => {
    const h = setup({ artisanLevel: 9, pass: { ...defaultPass(), season: 0, xp: 5 * XP_PER_LEVEL, claimed: [1, 2, 3, 4] } });
    h.step(1);
    const before = h.engine.state().vault.keys;
    expect(h.engine.pass.claim(5)).toEqual([{ kind: 'keys', amount: 1 }, { kind: 'gems', amount: 10 }]);
    expect(h.engine.state().vault.keys).toBe(before + 1);
  });

  it('pays a finished season on the next visit', () => {
    const h = setup({ artisanLevel: 9, gems: 0, pass: { ...defaultPass(), season: 0, xp: 390 } });
    h.clock = Date.parse('2026-06-01T12:00:00Z');
    h.reload();
    h.step(1);
    expect(h.engine.state().gems).toBe(3);
    expect(h.engine.pass.view()).toMatchObject({ xp: 0, level: 0, paid: [{ kind: 'gems', amount: 3 }] });
    h.clock += DAY;
    h.step(1);
    expect(h.engine.state().gems).toBe(3);
  });

  it('moves a season of version 7 over once: the same level, the same share of the next, no level paid twice', () => {
    const { per: _, ...old } = { ...defaultPass(), season: 0, xp: 860, claimed: [1, 2, 3, 4, 5, 6] };
    const once = sanitizePass(old);
    expect(once).toMatchObject({ xp: 2580, per: XP_PER_LEVEL, claimed: old.claimed });
    expect(sanitizePass(JSON.parse(JSON.stringify(once)))).toEqual(once);
    const h = setup({ artisanLevel: 9, pass: old as PassSave });
    h.step(1);
    expect(h.engine.pass.view()).toMatchObject({ level: 8, into: 180, per: 300 });
    expect(h.engine.pass.waiting()).toBe(2);
    h.reload();
    h.step(1);
    expect(h.engine.pass.view()).toMatchObject({ level: 8, into: 180 });
  });

  it('loads a save from before the pass, and a broken one', () => {
    const h = setup({ artisanLevel: 30, pass: undefined });
    h.step(1);
    expect(h.engine.pass.view()).toMatchObject({ open: true, xp: 0, level: 0 });
    expect(sanitizePass({ season: 'x', xp: -4, claimed: [1, 1, 'a', 900], daily: [null, { id: '<b>' }] }))
      .toEqual({ ...defaultPass(), season: -1, claimed: [1] });
    expect(h.clock).toBeGreaterThanOrEqual(T0);
  });
});
