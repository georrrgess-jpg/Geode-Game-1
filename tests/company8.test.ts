/** Version 8 in the running engine: eggs, the lead, forging, chapters and the later prizes of the road. */
import { describe, expect, it } from 'vitest';
import { blankBuddies, EGG_ROCKS, type BuddiesSave } from '../src/buddy/save';
import { OLD_FORMS } from '../src/buddy/roster';
import { getTier } from '../src/data/catalog';
import * as B from '../src/game/balance';
import { LATE_GEMS, ROAD_STOPS, mergeRoadExtra, payPast, sanitiseRoadExtra } from '../src/game/roadExtra';
import type { SaveState } from '../src/shared/types';
import { crack, DAY, EPIC, setup, strike } from './harness';

const company = (over: Partial<BuddiesSave> = {}): BuddiesSave =>
  ({ ...blankBuddies(), owned: { pip: { rocks: 0, seen: true } }, lead: 'pip', laid: 1, seed: 9, given: ['first'], firstDone: true, ...over });
const eggAt = (rocks: number): BuddiesSave['eggs'] => [{ n: 1, kind: 'workshop', holds: 'golem', rocks, need: EGG_ROCKS }];
const full = (...places: number[]): Record<string, number> => Object.fromEntries(places.flatMap((p) => getTier(p).crystalIds.map((id) => [id, 1])));

describe('eggs', () => {
  it('warm by one for each rock, crack at 20, 40 and 55 and wait for the tap', () => {
    const h = setup({ chiselLevel: 1, buddies: company({ eggs: eggAt(19) }) });
    crack(h);
    expect(h.of('egg-crack')).toHaveLength(1);
    expect(h.of('egg-crack')[0]!.share).toBeCloseTo(20 / 60);
    const near = setup({ chiselLevel: 1, buddies: company({ eggs: eggAt(59) }) });
    expect(near.engine.hatch()).toBeNull();
    crack(near);
    expect(near.of('egg-ready')).toHaveLength(1);
    expect(near.engine.view().egg).toEqual({ share: 1, rarity: 'RARE', line: 1 });
    expect(near.engine.hatch()).toMatchObject({ id: 'golem', repeat: false });
    expect(near.of('buddy-hatched')).toEqual([{ type: 'buddy-hatched', id: 'golem', repeat: false, mastery: 0 }]);
    expect(near.stored().buddies.owned.golem).toBeDefined();
    expect(near.engine.view()).toMatchObject({ lead: 'pip', egg: null });
  });

  it('bring Pip to a new game at level 3, and the Buddy upgrade with him', () => {
    const h = setup({ artisanLevel: 3 });
    expect(h.engine.view()).toMatchObject({ lead: null, buddyCount: 0 });
    h.engine.claimLevel(3);
    for (let i = 0; i < 15; i++) crack(h);
    expect(h.of('egg-ready')).toHaveLength(1);
    h.engine.hatch();
    expect(h.engine.state().chiselLevel).toBe(1);
    expect(h.engine.view()).toMatchObject({ lead: 'pip', buddyCount: 1, buddyForm: 0 });
  });

  it('bring him at rock 40 when level 3 was collected long ago', () => {
    const h = setup({ artisanLevel: 6, claimedLevels: [2, 3, 4, 5, 6], totalCracks: 90 });
    crack(h);
    expect(h.engine.state().buddies.eggs[0]).toMatchObject({ holds: 'pip', from: 'first' });
  });

  it('lay once for a full shelf, however often the game is opened', () => {
    const have = full(1);
    delete have[getTier(1).crystalIds[4]!];
    const h = setup({ discovered: have, tutorial: B.TUTORIAL_DONE }, EPIC);
    crack(h);
    expect(h.of('shelf-complete')).toHaveLength(1);
    expect(h.of('egg-laid').map((e) => e.egg.from)).toEqual(['shelf-1']);
    h.engine.flush();
    h.reload();
    expect(h.of('egg-laid')).toHaveLength(1);
  });

  it('give old full shelves three eggs, one a day, and gems for the others', () => {
    const h = setup({ chiselLevel: 5, unlockedTier: 6, discovered: full(1, 2, 3, 4, 5), buddies: undefined });
    expect(h.engine.state().gems).toBe(2 * 40);
    const laid = (): number => h.engine.state().buddies.eggs.filter((e) => e.from?.startsWith('shelf-')).length;
    expect(laid()).toBe(1);
    h.engine.flush();
    h.reload();
    expect(laid()).toBe(1);
    for (let day = 1; day <= 4; day++) {
      h.clock += DAY;
      h.engine.flush();
      h.reload();
    }
    expect(laid()).toBe(3);
    expect(h.engine.state().gems).toBe(2 * 40);
  });
});

describe('the lead', () => {
  const worth = (buddies: BuddiesSave): number => setup({ chiselLevel: 1, buddies }).engine.coinMultiplier();

  it('works once he has seen 100 rocks, and only as the lead', () => {
    const base = worth(company());
    expect(worth(company({ owned: { pip: { rocks: 100, seen: true } } })) / base).toBeCloseTo(1.006);
    expect(worth(company({ owned: { pip: { rocks: 3000, seen: true } } })) / base).toBeCloseTo(1.01);
    const second = company({ owned: { pip: { rocks: 3000, seen: true }, golem: { rocks: 0, seen: true } }, lead: 'golem', helpers: ['pip'] });
    expect(worth(second) / base).toBeCloseTo(1);
  });

  it('changes places when asked, and is remembered', () => {
    const h = setup({ chiselLevel: 1, buddies: company({ owned: { pip: { rocks: 0, seen: true }, sprite: { rocks: 0, seen: false } } }) });
    expect(h.engine.bring('sprite', 0)).toBe(true);
    expect(h.engine.bring('atlas', 0)).toBe(false);
    expect(h.engine.bring('pip', 1)).toBe(true);
    expect(h.engine.view()).toMatchObject({ lead: 'sprite', helpers: ['pip'], buddyForm: 3, buddyCount: 2 });
    h.reload();
    expect(h.engine.view()).toMatchObject({ lead: 'sprite', helpers: ['pip'] });
  });

  it('Barnaby keeps two of a broken streak, once in thirty rocks', () => {
    const h = setup({ chiselLevel: 1, buddies: company({ owned: { barnaby: { rocks: 3000, seen: true } }, lead: 'barnaby' }) });
    for (let i = 0; i < 31; i++) crack(h);
    strike(h, 'MISS');
    expect(h.engine.view().streak).toBe(2);
    h.until(() => h.engine.view().phase === 'IDLE' && !h.engine.view().split);
    for (let i = 0; i < 3; i++) crack(h);
    strike(h, 'MISS');
    expect(h.engine.view().streak).toBe(0);
  });
});

describe('forging and chapters', () => {
  it('takes gems, adds one percent a step and stops at three', () => {
    const h = setup({ gems: 9_000, ownedHammers: ['magnet'], equippedHammer: 'magnet' });
    const before = h.engine.coinMultiplier();
    expect(h.engine.forge('guard')).toBe(false);
    expect([h.engine.forge('magnet'), h.engine.forge('magnet'), h.engine.forge('magnet'), h.engine.forge('magnet')]).toEqual([true, true, true, false]);
    expect(h.engine.state().gems).toBe(500);
    expect(h.engine.coinMultiplier() / before).toBeCloseTo(1.03);
    expect(h.engine.view().forge).toEqual({ magnet: 3 });
    expect(h.of('hammer-forged').map((e) => e.step)).toEqual([1, 2, 3]);
  });

  it('pays a chapter at three ticks and at five, once, and an old save without a fuss', () => {
    const three = { discovered: full(1), tierCracks: [299, 0, 0, 0, 0, 0, 0, 0, 0] };
    const h = setup({ ...three, titan: { ...setup().engine.state().titan, medals: [1, 0, 0, 0, 0, 0, 0, 0, 0] } });
    crack(h);
    expect(h.engine.chapter(1).done).toBeGreaterThanOrEqual(2);
    const paid = setup({ ...three, tierCracks: [2000, 0, 0, 0, 0, 0, 0, 0, 0], radiant: full(1), titan: { ...h.engine.state().titan, medals: [3, 0, 0, 0, 0, 0, 0, 0, 0] } });
    expect(paid.of('chapter-prize')).toHaveLength(0);
    expect(paid.engine.chapter(1)).toMatchObject({ done: 5, paid: 5 });
    expect(paid.engine.state().buddies.given).toContain('chapter-1');
  });
});

describe('the later prizes of the road', () => {
  const everyLevel = Array.from({ length: 59 }, (_, i) => i + 2);

  it('wait for a player who is long past them, each once', () => {
    const h = setup({ artisanLevel: 60, claimedLevels: everyLevel, ownedHammers: ['magnet'], equippedHammer: 'magnet' });
    expect(h.engine.levelRoad().claimable).toEqual(ROAD_STOPS.map((s) => s.level));
    for (const level of h.engine.levelRoad().claimable) expect(h.engine.claimLevel(level), `level ${level}`).not.toBeNull();
    expect(h.engine.levelRoad().claimable).toEqual([]);
    expect(h.engine.claimLevel(44)).toBeNull();
    const s = h.engine.state();
    expect(s.forge).toEqual({ magnet: 1 });
    expect(s.buddies.given).toEqual(expect.arrayContaining(['road-42', 'road-55']));
    // what is still to come has paid gems, and is remembered; the entrance at level 60 brings its own
    expect(s.gems).toBe(LATE_GEMS * (s.roadExtra.late.length + 1));
    h.reload();
    expect(h.engine.levelRoad().claimable).toEqual([]);
    expect(h.engine.state().gems).toBe(s.gems);
  });

  it('always have something to show for a claim', () => {
    const h = setup({ artisanLevel: 60, claimedLevels: everyLevel, ownedHammers: ['magnet'], equippedHammer: 'magnet' });
    const got = Object.fromEntries(h.engine.levelRoad().claimable.map((level) => [level, h.engine.claimLevel(level)!]));
    for (const { level, name } of ROAD_STOPS) {
      expect(got[level]!.length, `level ${level}`).toBeGreaterThan(0);
      const late = h.engine.state().roadExtra.late.includes(level);
      expect(got[level]!.some((r) => r.follows === name), `level ${level}`).toBe(late);
    }
    expect(got[42]).toEqual([{ kind: 'egg', amount: 1 }]);
    expect(got[55]).toEqual([{ kind: 'egg', amount: 1, epic: true }]);
    expect(got[50]).toEqual([{ kind: 'chest', amount: 1 }, { kind: 'forge', amount: 1 }]);
  });

  it('go on past the last level: a chest every fifth star, more every tenth', () => {
    const save = sanitiseRoadExtra(undefined);
    expect(payPast(save, 4)).toEqual({ chests: 0, big: 0 });
    expect(payPast(save, 10)).toEqual({ chests: 2, big: 1 });
    expect(payPast(save, 10)).toEqual({ chests: 0, big: 0 });
    const h = setup({ artisanLevel: 60, claimedLevels: everyLevel, masteryStars: 10 });
    expect(h.engine.state().chestsReady).toBe(2);
    h.engine.flush();
    h.reload();
    expect(h.engine.state().chestsReady).toBe(2);
  });

  it('are joined from two devices without owing a thing twice', () => {
    const a = { paid: [42, 44], late: [44], given: [], past: 5 };
    const b = { paid: [44, 47], late: [47], given: [], past: 9 };
    expect(mergeRoadExtra(a, b)).toEqual({ paid: [42, 44, 47], late: [44, 47], given: [44], past: 9 });
    for (const junk of [null, 3, [], { paid: 'x', late: [44], given: [99], past: -4 }]) expect(sanitiseRoadExtra(junk)).toEqual({ paid: [], late: [], given: [], past: 0 });
  });
});

describe('saves from before', () => {
  const levels = (to: number): number[] => Array.from({ length: to - 1 }, (_, i) => i + 2);
  const base = { version: 2, tutorial: 999, dailyLast: '2025-06-15', tips: ['vault-intro'] };
  const OLD: Record<string, { raw: object; friends: string[] }> = {
    'version 1': { friends: OLD_FORMS.map((f) => f.id), raw: {
      version: 2, coins: 5321, gems: 140, lifetimeCoins: 90_000, hammerLevel: 12, luckLevel: 6, chiselLevel: 4, unlockedTier: 4, selectedTier: 4,
      artisanLevel: 11, artisanXp: 30, tierCracks: [80, 40, 20, 9, 0, 0, 0, 0], discovered: { 'chalk-quartz': 12 }, shelfClaimed: [1],
      ownedHammers: ['magnet'], equippedHammer: 'magnet', totalShards: 1, totalCracks: 149, rockCount: 160, muted: false, music: true,
    } },
    'a first evening': { friends: ['pip'], raw: { ...base, coins: 48_000, gems: 140, lifetimeCoins: 150_000, hammerLevel: 9, luckLevel: 5, chiselLevel: 2, unlockedTier: 2, selectedTier: 2, artisanLevel: 5, claimedLevels: [2, 3], totalCracks: 190, rockCount: 190, tierCracks: [150, 40] } },
    'never bought the Buddy': { friends: [], raw: { ...base, coins: 900, lifetimeCoins: 9_000, hammerLevel: 6, artisanLevel: 4, claimedLevels: [2], totalCracks: 90, rockCount: 90, tierCracks: [90] } },
    'half way': { friends: ['pip', 'sprocket', 'golem'], raw: { ...base, coins: 9e6, gems: 1900, lifetimeCoins: 9e7, hammerLevel: 34, luckLevel: 18, chiselLevel: 11, unlockedTier: 4, selectedTier: 4, artisanLevel: 19, claimedLevels: levels(17), totalCracks: 1700, rockCount: 1700, tierCracks: [400, 450, 500, 350], ownedHammers: ['magnet', 'guard'], equippedHammer: 'magnet', titan: { medals: [3, 2, 1, 0], best: [9, 5, 2, 0], attempts: [4, 3, 1, 0], woken: [] } } },
    'eight places done': { friends: OLD_FORMS.map((f) => f.id), raw: { ...base, coins: 3e12, gems: 900, lifetimeCoins: 4e13, hammerLevel: 95, luckLevel: 45, chiselLevel: 22, unlockedTier: 8, selectedTier: 8, artisanLevel: 46, claimedLevels: levels(45), totalCracks: 9500, rockCount: 9500, tierCracks: Array(8).fill(1200), shelfClaimed: [1, 2, 3, 4, 5, 6, 7, 8], discovered: full(1, 2, 3, 4, 5, 6, 7, 8), titan: { medals: [3, 3, 2, 2, 1, 1, 0, 0], best: Array(8).fill(4), attempts: Array(8).fill(4), woken: [11, 82] } } },
    'started over at level 60': { friends: OLD_FORMS.map((f) => f.id), raw: { ...base, coins: 10, gems: 9000, lifetimeCoins: 1e13, hammerLevel: 1, chiselLevel: 0, unlockedTier: 1, selectedTier: 1, artisanLevel: 60, claimedLevels: levels(60), totalShards: 14, totalCracks: 30_000, rockCount: 30_000, tierCracks: Array(9).fill(3000), ownedHammers: ['magnet', 'guard', 'fever', 'prism', 'lucky', 'cosmic'], equippedHammer: 'cosmic' } },
  };

  it.each(Object.entries(OLD))('%s: old friends are there and nothing is lost', (_, { raw, friends }) => {
    const h = setup(raw as Partial<SaveState>);
    const s = h.engine.state();
    const was = raw as Partial<SaveState>;
    expect(Object.keys(s.buddies.owned)).toEqual(friends);
    expect(s.buddies.lead).toBe(friends.at(-1) ?? null);
    for (const key of ['coins', 'hammerLevel', 'luckLevel', 'chiselLevel', 'artisanLevel', 'unlockedTier', 'claimedLevels', 'ownedHammers', 'discovered', 'shelfClaimed', 'totalCracks', 'totalShards'] as const) {
      if (was[key] !== undefined) expect(s[key], key).toEqual(was[key]);
    }
    expect(s.gems).toBeGreaterThanOrEqual(was.gems ?? 0);
    was.titan?.medals.forEach((m, i) => expect(s.titan.medals[i]).toBe(m));
    was.titan?.best.forEach((m, i) => expect(s.titan.best[i]).toBe(m));
    // and playing on, saving and opening it again keeps it so
    for (let i = 0; i < 3; i++) crack(h);
    const before = { friends: Object.keys(h.engine.state().buddies.owned), gems: h.engine.state().gems, eggs: h.engine.state().buddies.eggs.length };
    h.reload();
    expect({ friends: Object.keys(h.engine.state().buddies.owned), gems: h.engine.state().gems, eggs: h.engine.state().buddies.eggs.length }).toEqual(before);
  });
});
