/**
 * The v2 reward loops and onboarding rules (docs/DESIGN_V2.md): Level Road, goals, chests, coin
 * boost, daily gift, milestones, golden geodes, tutorial gating and pause reasons.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chestRewards, dailyRewards, goalFor, isBigGoal, levelRewards, targetBeforeV7 } from '../src/data/rewards';
import * as B from '../src/game/balance';
import { defaultSave } from '../src/save/storage';
import { TUTORIAL_RARITY_STEP } from '../src/game/engine';
import { ROAD_DONE_GEMS, ROAD_STEP_GEMS } from '../src/game/forging';
import type { GeodeDebug, SaveState } from '../src/shared/types';
import { COMMON, DAY, EPIC, FINE, HOUR, T0, crack, isReady, setup, strike, type Harness } from './harness';

afterEach(() => vi.unstubAllGlobals());

/** Skip the first-discovery gems so gem totals are about rewards only. */
const known = { discovered: { 'chalk-quartz': 1, 'pebble-agate': 1 } };
const goal = (index: number, progress = 0, tier = 1, target?: number) => ({ index, tier, progress, ...(target ? { target } : {}) });
/** Three goals of one kind: 'crack' first, the other two out of the way. */
const goals = (first: ReturnType<typeof goal>) => [first, goal(900), goal(901)];
/** Goal number of the first goal of a type in the repeating cycle. */
const indexOf = (type: string): number => {
  for (let i = 0; ; i++) if (goalFor(i, 1).type === type) return i;
};

describe('Level Road', () => {
  it('pays nothing on its own when the level rises', () => {
    const h = setup({ ...known, artisanXp: B.xpForLevel(1) - 1 });
    crack(h, 'GOOD');
    expect(h.of('level-up')).toHaveLength(1);
    expect(h.engine.state().gems).toBe(0);
    expect(h.engine.levelRoad()).toMatchObject({ level: 2, claimed: [], claimable: [2] });
  });

  it('claims each reached level exactly once, even across a reload', () => {
    const h = setup({ artisanLevel: 7 });
    expect(h.engine.levelRoad().claimable).toEqual([2, 3, 4, 5, 6, 7]);
    const paid = h.engine.claimLevel(2)!;
    // 30 cracks of a 10-coin rock, and the vault key of an even level
    expect(paid).toEqual([{ kind: 'coins', amount: 300 }, { kind: 'keys', amount: 1 }]);
    expect(h.engine.state().coins).toBe(300);
    expect(h.of('level-reward')).toEqual([{ type: 'level-reward', level: 2, rewards: paid }]);
    expect(h.of('payout').at(-1)).toEqual({ type: 'payout', coins: 300, gems: 0, source: 'level' });
    expect(h.engine.claimLevel(2)).toBeNull();
    h.reload();
    expect(h.engine.claimLevel(2)).toBeNull();
    expect(h.engine.state().coins).toBe(300);
    expect(h.engine.levelRoad().claimed).toEqual([2]);
  });

  it('refuses levels not reached and nonsense', () => {
    const h = setup({ artisanLevel: 4 });
    for (const level of [1, 5, 2.5, -1, Number.NaN]) expect(h.engine.claimLevel(level)).toBeNull();
    expect(h.of('denied')).toHaveLength(5);
  });

  it('gives free upgrade levels, with milestone gems on the way', () => {
    const h = setup({ artisanLevel: 40, hammerLevel: 9 });
    h.engine.claimLevel(5); // +2 Power
    expect(h.engine.state().hammerLevel).toBe(11);
    expect(h.of('upgrade')).toEqual([{ type: 'upgrade', kind: 'hammer', level: 11 }]);
    expect(h.of('hammer-evolve')).toEqual([{ type: 'hammer-evolve', visual: 'iron' }]);
    expect(h.of('milestone')).toEqual([{ type: 'milestone', kind: 'hammer', level: 10, gems: B.MILESTONE_GEMS }]);
    expect(h.engine.state().gems).toBe(B.MILESTONE_GEMS);
    h.engine.claimLevel(9); // +2 Fortune
    expect(h.engine.state().luckLevel).toBe(3);
    h.engine.claimLevel(3); // the egg with the first buddy in it
    expect(h.engine.state().chiselLevel).toBe(0);
    expect(h.of('egg-laid')[0]!.egg).toMatchObject({ holds: 'pip', from: 'first' });
    h.engine.state().buddies.eggs[0]!.rocks = 15;
    expect(h.engine.hatch()).toMatchObject({ id: 'pip', repeat: false });
    expect(h.engine.state().chiselLevel).toBe(1);
    expect(h.engine.view()).toMatchObject({ buddyCount: 1, buddyForm: 0 });
    expect(h.of('level-reward')[0]!.level).toBe(5);
    // the claim is announced before what it causes
    expect(h.events.findIndex((e) => e.type === 'level-reward')).toBeLessThan(h.events.findIndex((e) => e.type === 'upgrade'));
  });

  it('has one egg of Pip: brought to the nest at rock 40 it is the prize of level 3', () => {
    const h = setup({ ...known, artisanLevel: 3, totalCracks: 38 });
    crack(h);
    expect(h.of('egg-laid')).toHaveLength(0);
    expect(h.engine.levelRoad().claimable).toContain(3);
    crack(h);
    expect(h.of('egg-laid')).toHaveLength(1);
    expect(h.engine.levelRoad().claimable).toEqual([2]);
    expect(h.engine.claimLevel(3)).toBeNull();
    h.engine.state().buddies.eggs[0]!.rocks = 15;
    expect(h.engine.hatch()).toMatchObject({ id: 'pip', repeat: false });
    for (let i = 0; i < 5; i++) crack(h);
    expect(h.engine.state().chiselLevel).toBe(1);
    expect(h.of('egg-laid')).toHaveLength(1);
  });

  it('pays a game that had the egg and never took level 3 what that level would have paid', () => {
    const buddies = { ...defaultSave(T0).buddies, owned: { pip: { rocks: 20, seen: true } }, lead: 'pip' as const, laid: 1, given: ['first'], firstDone: true };
    const h = setup({ ...known, artisanLevel: 4, totalCracks: 90, chiselLevel: 2, claimedLevels: [2], buddies });
    crack(h);
    crack(h);
    expect(h.engine.state().chiselLevel).toBe(3);
    expect(h.engine.levelRoad().claimable).toEqual([4]);
  });

  it('gives boost, chests, workshop and a free hammer', () => {
    const h = setup({ artisanLevel: 40 });
    h.engine.claimLevel(6);
    expect(h.engine.view().boostCracks).toBe(20);
    expect(h.of('boost-start')).toEqual([{ type: 'boost-start', cracks: 20 }]);
    expect(h.engine.claimLevel(8)).toEqual([{ kind: 'workshop', amount: 1, era: 2 }, { kind: 'chest', amount: 1 }, { kind: 'keys', amount: 1 }]);
    expect(h.engine.chest().ready).toBe(1);
    expect(h.of('chest-ready')).toEqual([{ type: 'chest-ready', ready: 1 }]);
    h.engine.claimLevel(10);
    expect(h.engine.state()).toMatchObject({ ownedHammers: ['magnet'], equippedHammer: 'magnet', gems: 10 });
    expect(h.of('buy-hammer')).toEqual([{ type: 'buy-hammer', id: 'magnet' }]);
  });

  it('forges a hammer already owned, with a few gems on top, and pays 500 once it is done', () => {
    const h = setup({ artisanLevel: 40, ownedHammers: ['magnet'] });
    expect(h.engine.claimLevel(10)).toEqual([
      { kind: 'gems', amount: ROAD_STEP_GEMS }, { kind: 'gems', amount: 10 }, { kind: 'keys', amount: 1 },
    ]);
    expect(h.engine.state()).toMatchObject({ gems: ROAD_STEP_GEMS + 10, ownedHammers: ['magnet'], equippedHammer: 'standard', forge: { magnet: 1 } });
    expect(h.of('buy-hammer')).toHaveLength(0);
    expect(h.of('hammer-forged')).toEqual([{ type: 'hammer-forged', id: 'magnet', step: 1 }]);
    const done = setup({ artisanLevel: 40, ownedHammers: ['magnet'], forge: { magnet: 3 } });
    expect(done.engine.claimLevel(10)![0]).toEqual({ kind: 'gems', amount: ROAD_DONE_GEMS });
  });

  it('turns upgrade levels that do not fit into gems', () => {
    const h = setup({ artisanLevel: 40, hammerLevel: 999 });
    const paid = h.engine.claimLevel(5)!;
    expect(paid.map((r) => r.kind)).toEqual(['gems']);
    expect(h.engine.state().hammerLevel).toBe(999);
    expect(h.engine.state().gems).toBe(paid[0]!.amount);
    expect(h.engine.buyHammer()).toBe(false);
  });

  it('starts a gifted Gold Fever on the waiting rock, and gems if one is already stored', () => {
    const h = setup({ artisanLevel: 40 });
    h.engine.setPaused(true);
    h.engine.claimLevel(12);
    expect(h.engine.state().feverCharge).toBe(B.FEVER_EVERY);
    expect(h.of('fever-start')).toHaveLength(0);
    h.engine.setPaused(false);
    h.step(0.05);
    expect(h.engine.view().feverActive).toBe(true);
    // Paused before the first update, so the stored charge has not ignited yet.
    const full = setup({ artisanLevel: 40, feverCharge: B.FEVER_EVERY }, COMMON, false);
    full.engine.setPaused(true);
    expect(full.engine.claimLevel(12)!.every((r) => r.kind === 'gems' || r.kind === 'keys')).toBe(true);
    expect(full.engine.state().gems).toBe(30);
  });

  it('keeps paying past level 40', () => {
    const h = setup({ artisanLevel: 45 });
    expect(h.engine.claimLevel(45)).toEqual(levelRewards(45));
    expect(h.engine.levelRoad().claimable).toHaveLength(43);
  });

  it('can claim every level of a veteran save without error', () => {
    const h = setup({ artisanLevel: 42 });
    for (const level of h.engine.levelRoad().claimable) expect(h.engine.claimLevel(level)!.length).toBeGreaterThan(0);
    expect(h.engine.levelRoad().claimable).toEqual([]);
    expect(h.engine.state().ownedHammers).toHaveLength(5);
  });
});

describe('goals', () => {
  it('starts with three goals and counts only from then on', () => {
    const h = setup({ totalCracks: 500 });
    expect(h.engine.goals().map((g) => [g.slot, g.def.type, g.progress, g.done])).toEqual([
      [0, 'crack', 0, false], [1, 'perfect', 0, false], [2, 'upgrade', 0, false],
    ]);
    expect(h.stored().goals).toHaveLength(0); // saved with the next autosave
    h.step(B.AUTOSAVE_SECONDS + 0.1);
    expect(h.stored().goals).toHaveLength(3);
  });

  it('makes every fifth goal a big one that pays like the others and waits to be collected', () => {
    const big = Array.from({ length: 60 }, (_, i) => i).filter(isBigGoal);
    expect(big[0]).toBeGreaterThanOrEqual(10);
    big.slice(1).forEach((n, i) => expect(n - big[i]!).toBe(5));
    // the pay follows the ladder of its kind alone (tests/pacing.test.ts hangs on it): no less than the same goal a lap before
    const pay = (i: number): number => goalFor(i, 3, 5000, 5000).rewards[0]!.amount;
    for (const i of big.filter((n) => n >= 15)) expect(pay(i)).toBeGreaterThanOrEqual(pay(i - 12));
    const at = big[0]!;
    const def = goalFor(at, 1);
    expect(def.big).toBe(true);
    const h = setup({ ...known, goals: [{ index: at, tier: 1, progress: def.target }], nextGoalIndex: at + 1 });
    h.step(1);
    expect(h.of('goal-done').some((e) => e.slot === 0 && e.auto)).toBe(false);
    expect(h.engine.goals()[0]!.done).toBe(true);
    expect(h.engine.claimGoal(0)).toEqual(def.rewards);
    expect(h.engine.claimGoal(0)).toBeNull();
  });

  it('announces completion once, pays once and hands out the next goal', () => {
    const h = setup(known);
    for (let i = 0; i < 6; i++) crack(h, 'PERFECT');
    // it pays by itself in the frame it is done; the third Perfect has taken goal 3 by then, so goal 4 comes next
    expect(h.of('goal-done').filter((e) => e.slot === 0)).toEqual([{ type: 'goal-done', slot: 0, auto: true, def: expect.objectContaining({ title: goalFor(0, 1).title }) }]);
    expect(h.of('goal-progress').filter((e) => e.slot === 0).length).toBeGreaterThanOrEqual(5);
    // 30 cracks' worth
    const reward = [{ kind: 'coins' as const, amount: 300 }];
    expect(h.of('goal-claimed').filter((e) => e.slot === 0)).toEqual([{ type: 'goal-claimed', slot: 0, rewards: reward }]);
    expect(h.of('payout').filter((e) => e.source === 'goal' && e.coins > 0)).toEqual([{ type: 'payout', coins: 300, gems: 0, source: 'goal' }]);
    expect(h.engine.goals()[0]).toMatchObject({ done: false, def: { title: goalFor(4, 1).title } });
    expect(h.engine.claimGoal(0)).toBeNull();
    expect(h.engine.claimGoal(7)).toBeNull();
    h.reload();
    expect(h.engine.claimGoal(0)).toBeNull();
    expect(h.engine.goals()[0]!.def.title).toBe(goalFor(4, 1).title);
    expect(h.engine.state().nextGoalIndex).toBe(5);
  });

  it('lets the first one be claimed by hand while the lesson runs, and pays what is left as it ends', () => {
    const h = setup({ ...known, tutorial: 5, goals: [goal(0, 5), goal(1, 3), goal(900)] });
    h.step(0.1);
    expect(h.of('goal-claimed')).toHaveLength(0);
    expect(h.engine.claimGoal(0)).toEqual([{ kind: 'coins', amount: 300 }]);
    expect(h.engine.goals()[1]!.done).toBe(true);
    h.engine.setTutorial(B.TUTORIAL_DONE);
    h.step(0.1);
    expect(h.of('goal-claimed').map((e) => e.slot)).toEqual([0, 1]);
    expect(h.engine.goals().some((g) => g.done)).toBe(false);
  });

  it('asks about 2.5 times what it did before version 8, and pays 2.5 times the gems', () => {
    const asked = (i: number): number => goalFor(i, 3, 100).target / targetBeforeV7(i, 100);
    const ratios = Array.from({ length: 12 }, (_, i) => asked(3 + i));
    expect(Math.min(...ratios)).toBeGreaterThanOrEqual(1.8);
    expect(ratios.reduce((a, b) => a + b, 0) / 12).toBeGreaterThan(2);
    expect(Math.max(...ratios)).toBeLessThanOrEqual(2.7);
    for (let i = 3; i < 600; i++) expect(goalFor(i, 3).type === 'streak' ? goalFor(i, 3).target : 0).toBeLessThanOrEqual(15);
  });

  it('never asks more of a goal on the board than it was handed out with', () => {
    const jackpots = 3 + 5 * 12 + 4; // the sixth time round
    const today = goalFor(jackpots, 3);
    const then = targetBeforeV7(jackpots, 1);
    expect([today.title, then]).toEqual(['Hit 16 Jackpots', 8]);
    expect(goalFor(jackpots, 3, 1, 1, then)).toMatchObject({ target: 8, title: 'Hit 8 Jackpots', rewards: today.rewards });
    // a target from an older table, or a broken save, cannot make it harder either
    expect(goalFor(jackpots, 3, 1, 1, 400).target).toBe(16);
    // "Earn coins" of the fifth lap, as the save from before v7 had it
    expect(targetBeforeV7(3 + 4 * 12 + 8, 5_000)).toBe(3_000_000);
  });

  it('counts purchases as upgrades', () => {
    const h = setup({ coins: 1000 });
    h.engine.buyLuck();
    expect(h.of('goal-claimed').map((e) => e.slot)).toEqual([2]);
  });

  it.each([
    ['jackpot', 'JACKPOT', 1], ['perfect', 'JACKPOT', 1], ['streak', 'PERFECT', 2],
  ] as const)('tracks %s goals from player strikes', (type, grade, cracks) => {
    const h = setup({ goals: goals(goal(indexOf(type))), nextGoalIndex: 902 });
    for (let i = 0; i < cracks; i++) crack(h, grade);
    expect(h.engine.goals()[0]!.progress).toBe(cracks);
  });

  it('tracks rare, mega, fever and coin goals', () => {
    const rare = setup({ goals: goals(goal(indexOf('rare'))) }, EPIC);
    crack(rare, 'GOOD');
    expect(rare.engine.goals()[0]!.progress).toBe(1);

    const mega = setup({ goals: goals(goal(indexOf('mega'), 0, 1, 2)), rockCount: B.MEGA_EVERY - 1 });
    crack(mega, 'GOOD');
    expect(mega.engine.goals()[0]!.progress).toBe(1);

    const fever = setup({ goals: goals(goal(indexOf('fever'), 0, 1, 2)), feverCharge: B.FEVER_EVERY });
    fever.step(0.1);
    expect(fever.engine.goals()[0]!.progress).toBe(1);

    const coins = setup({ goals: goals(goal(indexOf('coins'))), artisanLevel: 5 });
    coins.engine.claimLevel(2); // reward coins do not count
    expect(coins.engine.goals()[0]!.progress).toBe(0);
    const split = crack(coins, 'GOOD');
    expect(coins.engine.goals()[0]!.progress).toBe(split.result.coins);
  });

  it('tracks a won re-cut', () => {
    const h = setup({ goals: goals(goal(indexOf('recut'), 0, 1, 2)) }, EPIC);
    crack(h, 'GOOD');
    h.until(() => h.engine.view().recutOffer !== null, 2);
    h.engine.startRecut();
    h.until(() => {
      const v = h.engine.view();
      const turn = Math.PI * 2;
      const past = (((v.recut!.angle - v.recut!.windowStart) % turn) + turn) % turn;
      if (past < v.recut!.windowSize * 0.8) h.engine.tap();
      return h.of('recut-result').length > 0;
    }, 6, FINE);
    expect(h.of('recut-result')[0]!.success).toBe(true);
    expect(h.engine.goals()[0]!.progress).toBe(1);
    expect(h.stored().goals[0]!.progress).toBe(1);
  });

  it('brings unfinished coin goals back into reach after prestige', () => {
    const index = indexOf('coins');
    const h = setup({
      unlockedTier: 8, selectedTier: 8, lifetimeCoins: 16 * B.PRESTIGE_DIVISOR, goals: [goal(index, 900_000, 8), goal(0, 4, 8), goal(901)],
    });
    h.engine.prestige();
    const [coinGoal, other] = h.engine.goals();
    // back at the Riverbank with a fresh hammer: a crack is worth about 10 coins again
    const worth = B.crackWorth({ tier: 1, hammerLevel: 1, stars: 1, globalMult: h.engine.coinMultiplier() });
    expect(coinGoal).toMatchObject({ done: false, def: { target: B.crackReward(375, worth) } });
    expect(other).toMatchObject({ progress: 4, def: { rewards: [{ kind: 'coins', amount: B.crackReward(30, worth) }] } });
  });
});

describe('coin rewards follow what a crack pays', () => {
  const rich: Partial<SaveState> = {
    hammerLevel: 60, unlockedTier: 4, selectedTier: 4, artisanLevel: 40, chestsReady: 1, ownedHammers: ['magnet'],
    equippedHammer: 'magnet', tierCracks: [0, 0, 0, 120, 0, 0, 0, 0], ...known,
  };
  const worthOf = (h: Harness): number => B.crackWorth({
    tier: 4, hammerLevel: h.engine.state().hammerLevel, stars: 3, globalMult: h.engine.coinMultiplier(),
  });

  it('pays level, goal, chest and daily coins in cracks of the current place and upgrades', () => {
    const h = setup({ ...rich, goals: [goal(0, 5, 1), goal(900), goal(901)], tutorial: 5 });
    const worth = worthOf(h);
    expect(worth).toBeGreaterThan(10_000);
    // the screens preview with the same numbers that are paid
    expect(levelRewards(11)).toEqual([{ kind: 'coins', amount: B.crackReward(100, worth) }]);
    expect(h.engine.claimLevel(11)).toEqual(levelRewards(11));
    expect(h.engine.claimGoal(0)).toEqual([{ kind: 'coins', amount: B.crackReward(30, worth) }]);
    h.engine.setTutorial(B.TUTORIAL_DONE);
    expect(h.engine.claimDaily()).toEqual(dailyRewards(1, 4));
    expect(dailyRewards(1, 4)[0]!.amount).toBe(B.crackReward(50, worth));
    const chest = h.engine.openChest()!;
    expect(chest[0]!.amount / worth).toBeGreaterThanOrEqual(35);
    expect(chest[0]!.amount / worth).toBeLessThanOrEqual(90);
  });

  it('grows an unclaimed reward with Power but leaves a coin goal target where it was', () => {
    const index = indexOf('coins');
    const h = setup({ ...rich, coins: 1e12, goals: [goal(0, 4, 4)], nextGoalIndex: index });
    const before = h.engine.goals();
    expect(before[1]!.def.target).toBe(B.crackReward(375, worthOf(h)));
    for (let i = 0; i < 10; i++) h.engine.buyHammer();
    const after = h.engine.goals();
    expect(after[0]!.def.rewards[0]!.amount).toBeGreaterThan(before[0]!.def.rewards[0]!.amount);
    expect(after[1]!.def.target).toBe(before[1]!.def.target);
    expect(after[1]!.def.title).toBe(before[1]!.def.title);
    h.engine.flush();
    h.reload();
    expect(h.engine.goals()[1]!.def.target).toBe(before[1]!.def.target);
  });
});

describe('chests and boost', () => {
  it('fills a chest every CHEST_EVERY cracks', () => {
    const h = setup({ chestCharge: B.CHEST_EVERY - 2 });
    crack(h);
    expect(h.engine.chest()).toMatchObject({ ready: 0, charge: B.CHEST_EVERY - 1, need: B.CHEST_EVERY });
    crack(h);
    expect(h.engine.chest()).toMatchObject({ ready: 1, charge: 0, need: B.CHEST_EVERY });
    expect(h.of('chest-ready')).toEqual([{ type: 'chest-ready', ready: 1 }]);
  });

  /** A chest as a new player gets it, at 10 coins a crack. */
  const chestAt = (roll: number) => chestRewards(1, [roll, roll, roll], 10);

  it('opens a chest once, with three rewards', () => {
    const h = setup({ chestsReady: 1 });
    expect(h.engine.openChest()).toEqual(chestAt(COMMON));
    expect(h.engine.state().coins).toBe(800); // about 80 cracks, as a round number
    expect(h.engine.state().gems).toBe(8 + 12); // and the rare tenth slot: a big gem find
    expect(h.of('chest-opened')).toHaveLength(1);
    expect(h.of('payout').at(-1)!.source).toBe('chest');
    expect(h.engine.openChest()).toBeNull();
    h.reload();
    expect(h.engine.openChest()).toBeNull();
  });

  it.each([0, 0.25, 0.45, 0.65, 0.85])('pays whatever bonus is rolled (%f)', (roll) => {
    const h = setup({ chestsReady: 1 });
    h.rng = roll;
    expect(h.engine.openChest()).toEqual(chestAt(roll));
  });

  it('doubles coins for the boosted cracks, then ends', () => {
    const plain = crack(setup(), 'GOOD').result.coins;
    const h = setup({ boostCracks: 2 });
    expect(crack(h, 'GOOD').result.coins).toBe(plain * 2);
    expect(h.of('boost-end')).toHaveLength(0);
    expect(crack(h, 'GOOD').result.coins).toBe(plain * 2);
    expect(h.of('boost-end')).toHaveLength(1);
    expect(h.engine.view().boostCracks).toBe(0);
    expect(crack(h, 'GOOD').result.coins).toBe(plain);
  });
});

describe('daily gift', () => {
  it('can be claimed once per calendar day', () => {
    const h = setup();
    expect(h.of('daily-ready')).toEqual([{ type: 'daily-ready', day: 1 }]);
    expect(h.engine.daily()).toEqual({ claimable: true, day: 1 });
    expect(h.engine.claimDaily()).toEqual([{ kind: 'coins', amount: 500 }]);
    expect(h.engine.daily()).toEqual({ claimable: false, day: 1 });
    expect(h.engine.claimDaily()).toBeNull();
    h.reload();
    expect(h.engine.claimDaily()).toBeNull();
    expect(h.of('daily-ready')).toHaveLength(1);
    h.clock += DAY;
    expect(h.engine.daily()).toEqual({ claimable: true, day: 2 });
  });

  it('walks a seven-day week that missing days never resets', () => {
    const h = setup();
    for (let i = 1; i <= 8; i++) {
      const day = ((i - 1) % 7) + 1;
      expect(h.engine.daily()).toEqual({ claimable: true, day });
      expect(h.engine.claimDaily()!.length).toBeGreaterThan(0);
      expect(h.of('daily-claimed').at(-1)!.day).toBe(day);
      h.clock += 3 * DAY;
    }
    expect(h.engine.state().dailyCount).toBe(8);
  });

  it('is not paid again when the clock is turned back a day, but survives a badly wrong one', () => {
    const h = setup();
    h.engine.claimDaily();
    h.clock -= DAY;
    expect(h.engine.daily().claimable).toBe(false);
    h.clock -= 30 * DAY;
    expect(h.engine.daily().claimable).toBe(true);
  });

  it('announces a new day during play and on return', () => {
    const h = setup({ dailyLast: '2000-01-01' });
    h.engine.claimDaily();
    h.clock += DAY;
    h.step(B.AUTOSAVE_SECONDS + 0.2);
    expect(h.of('daily-ready')).toHaveLength(2);
    h.step(B.AUTOSAVE_SECONDS + 0.2);
    h.engine.onVisible();
    expect(h.of('daily-ready')).toHaveLength(2);
  });

  it('waits for the tutorial to end', () => {
    const h = setup({ tutorial: 0 });
    expect(h.engine.daily().claimable).toBe(false);
    expect(h.engine.claimDaily()).toBeNull();
    expect(h.of('daily-ready')).toHaveLength(0);
    h.engine.setTutorial(B.TUTORIAL_DONE);
    expect(h.of('daily-ready')).toHaveLength(1);
  });
});

describe('milestones', () => {
  it('pays gems on every fifth purchased level', () => {
    const h = setup({ coins: 100_000, hammerLevel: 9, chiselLevel: 3 });
    h.engine.buyHammer();
    h.engine.buyChisel();
    expect(h.of('milestone')).toEqual([{ type: 'milestone', kind: 'hammer', level: 10, gems: B.MILESTONE_GEMS }]);
    expect(h.of('payout').filter((e) => e.source === 'level')).toEqual([{ type: 'payout', coins: 0, gems: B.MILESTONE_GEMS, source: 'level' }]);
  });
});

describe('golden geodes', () => {
  const rockAfter = (rockCount: number) => setup({ rockCount }, EPIC).engine.view().geode;

  it('never appear before the 8th rock or as a Mega-Geode', () => {
    expect(rockAfter(B.GOLDEN_AFTER_ROCKS - 3).isGolden).toBe(false);
    expect(rockAfter(B.MEGA_EVERY - 1)).toMatchObject({ isMega: true, isGolden: false });
    expect(rockAfter(B.GOLDEN_AFTER_ROCKS).isGolden).toBe(true);
    expect(setup({ rockCount: 20 }, COMMON).engine.view().geode.isGolden).toBe(false);
  });

  it('pay GOLDEN_MULT', () => {
    const plain = crack(setup({ rockCount: 1 }, EPIC), 'GOOD').result.coins;
    const gold = crack(setup({ rockCount: 8 }, EPIC), 'GOOD').result.coins;
    expect(gold).toBe(plain * B.GOLDEN_MULT);
  });

  it('keep their shell when the player changes place', () => {
    const h = setup({ rockCount: 8, unlockedTier: 3 }, EPIC);
    h.rng = COMMON;
    h.engine.selectTier(3);
    expect(h.engine.view().geode).toMatchObject({ tier: 3, rarity: 'EPIC', isGolden: true, isTeaser: true });
    h.engine.selectTier(1);
    expect(h.engine.view().geode).toMatchObject({ tier: 1, rarity: 'EPIC', isGolden: true });
    expect(h.engine.state().rockCount).toBe(9);
  });

  it('marks every non-common geode as showing its rarity', () => {
    expect(setup({}, EPIC).engine.view().geode.isTeaser).toBe(true);
    expect(setup({}, COMMON).engine.view().geode.isTeaser).toBe(false);
  });
});

describe('tutorial', () => {
  const fresh = (save: Partial<SaveState> = {}, rng = COMMON): Harness => setup({ tutorial: 1, ...save }, rng);

  it('offers no re-cut and pays at once', () => {
    const h = fresh({}, EPIC);
    const split = crack(h, 'GOOD');
    expect(h.of('recut-offer')).toHaveLength(0);
    expect(h.engine.state().coins).toBe(split.result.coins);
  });

  it('has no Mega or golden geodes, and one Rare rock on the step that explains it', () => {
    const h = fresh();
    const rocks: string[] = [];
    const next = (): void => {
      crack(h, 'GOOD');
      h.until(() => isReady(h.engine.view()), 5);
      const g = h.engine.view().geode;
      expect(g.isMega).toBe(false);
      expect(g.isGolden).toBe(false);
      rocks.push(g.rarity);
    };
    h.until(() => isReady(h.engine.view()), 5);
    for (let i = 0; i < 10; i++) next();
    expect(rocks.every((r) => r === 'COMMON')).toBe(true);
    h.engine.setTutorial(TUTORIAL_RARITY_STEP);
    next();
    expect(rocks.at(-1)).toBe('RARE');
    expect(fresh({ rockCount: 40 }, EPIC).engine.view().geode.isGolden).toBe(false);
  });

  it('keeps the needle slower', () => {
    const travel = (h: Harness): number => {
      const before = h.engine.view().needle;
      h.step(0.1, FINE);
      return Math.abs(h.engine.view().needle - before);
    };
    expect(travel(fresh()) / travel(setup())).toBeCloseTo(B.TUTORIAL_NEEDLE_SPEED, 1);
  });

  it('makes the buddy wait', () => {
    const h = fresh({ chiselLevel: 5 });
    h.step(20);
    expect(h.of('buddy-chip')).toHaveLength(0);
    h.engine.setTutorial(B.TUTORIAL_DONE);
    h.step(20);
    expect(h.of('buddy-chip').length).toBeGreaterThan(0);
  });

  it('records its step and can be replayed', () => {
    const h = setup({ rockCount: 30 }, EPIC);
    expect(h.engine.view().geode.isGolden).toBe(true);
    h.rng = COMMON;
    h.engine.setTutorial(1);
    expect(h.engine.view().geode.isGolden).toBe(false);
    expect(h.engine.view().tutorial).toBe(1);
    expect(h.stored().tutorial).toBe(1);
    h.engine.setTutorial(500);
    expect(h.stored().tutorial).toBe(B.TUTORIAL_DONE);
    h.engine.setTutorial(Number.NaN);
    expect(h.stored().tutorial).toBe(B.TUTORIAL_DONE);
  });

  it('starts for a new player and not for a returning one', () => {
    expect(fresh({ tutorial: 0 }).engine.view().tutorial).toBe(0);
    expect(setup().engine.view().tutorial).toBe(B.TUTORIAL_DONE);
  });

  it('shows each one-time tip once', () => {
    const h = setup();
    h.engine.markTip('fever');
    h.engine.markTip('fever');
    h.engine.markTip('');
    expect(h.stored().tips).toEqual([B.STUDDED_INTRO_DONE, 'fever']);
  });
});

describe('pausing and the opening events', () => {
  it('holds the opening events until the first unpaused update', () => {
    const h = setup({ chiselLevel: 1, lastSeen: T0 - HOUR }, COMMON, false);
    h.engine.setPaused(true, 'title');
    h.step(2);
    h.engine.onHidden();
    h.engine.onVisible();
    expect(h.events.filter((e) => e.type !== 'payout')).toEqual([]);
    h.engine.setPaused(false, 'title');
    h.step(0.1);
    expect(h.events.map((e) => e.type)).toEqual(['spawn', 'daily-ready']);
    expect(h.engine.view().time - h.engine.view().geode.spawnedAt).toBeLessThan(0.2);
  });

  it('stays paused while any reason is left', () => {
    const h = setup();
    h.engine.setPaused(true, 'title');
    h.engine.setPaused(true);
    h.engine.setPaused(false, 'title');
    const { needle } = h.engine.view();
    h.step(0.5);
    expect(h.engine.view().needle).toBe(needle);
    h.engine.setPaused(false);
    h.engine.setPaused(false);
    h.step(0.5);
    expect(h.engine.view().needle).not.toBe(needle);
  });
});

describe('options and reset', () => {
  it('saves volumes and haptics', () => {
    const h = setup();
    h.engine.setVolume('musicVol', 0.3);
    h.engine.setVolume('sfxVol', 9);
    h.engine.setVolume('sfxVol', Number.NaN);
    h.engine.setOption('haptics', false);
    expect(h.stored()).toMatchObject({ musicVol: 0.3, sfxVol: 1, haptics: false });
    expect(h.of('options').at(-1)).toMatchObject({ musicVol: 0.3, sfxVol: 1, haptics: false });
  });

  it('starts over completely but keeps the sound settings', () => {
    const h = setup({ artisanLevel: 9, claimedLevels: [2], chestsReady: 3, tips: ['fever'], musicVol: 0.1, nextGoalIndex: 40 });
    h.engine.resetSave();
    expect(h.engine.state()).toMatchObject({
      claimedLevels: [], chestsReady: 0, tips: [], musicVol: 0.1, tutorial: 0, artisanLevel: 1,
    });
    expect(h.engine.goals().map((g) => g.def.type)).toEqual(['crack', 'perfect', 'upgrade']);
    expect(h.engine.view().tutorial).toBe(0);
  });
});

describe('nothing is lost', () => {
  it('saves coins on offer as if sold, so a killed tab keeps them', () => {
    const h = setup({}, EPIC);
    crack(h, 'GOOD');
    h.until(() => h.of('recut-offer').length === 1, 2);
    const { value } = h.of('recut-offer')[0]!;
    h.step(B.AUTOSAVE_SECONDS + 0.2);
    expect(h.engine.view().recutOffer).not.toBeNull();
    h.reload();
    expect(h.engine.state().coins).toBe(value);
  });

  it('keeps chest progress, boost and a finished goal across a reload', () => {
    const h = setup({ chestCharge: 3, boostCracks: 9 });
    for (let i = 0; i < 2; i++) strike(h, 'PERFECT');
    h.engine.flush();
    const before = structuredClone(h.engine.state());
    h.reload();
    const after = h.engine.state();
    for (const key of ['coins', 'chestCharge', 'boostCracks', 'goals', 'artisanXp'] as const) {
      expect(after[key], key).toEqual(before[key]);
    }
  });
});

describe('QA hook', () => {
  const hooked = (save: Partial<SaveState> = {}): { h: Harness; debug: GeodeDebug } => {
    const win: { __GEODE_DEBUG__?: GeodeDebug } = {};
    vi.stubGlobal('window', win);
    const h = setup(save);
    return { h, debug: win.__GEODE_DEBUG__! };
  };

  it('forces golden, rarity, chest and XP', () => {
    const { h, debug } = hooked();
    debug.forceGolden();
    expect(h.engine.view().geode.isGolden).toBe(true);
    debug.forceRarity('MYTHIC');
    expect(h.engine.view().geode).toMatchObject({ rarity: 'MYTHIC', isGolden: false, isTeaser: true });
    debug.forceRarity('COMMON');
    expect(h.engine.view().geode.isTeaser).toBe(false);
    debug.forceChest();
    expect(h.engine.chest().ready).toBe(1);
    debug.grantXp(B.xpForLevel(1) + B.xpForLevel(2));
    expect(debug.artisanLevel).toBe(3);
    expect(h.of('level-up')).toHaveLength(2);
  });

  it('skips the tutorial', () => {
    const { h, debug } = hooked({ tutorial: 0 });
    debug.skipTutorial();
    expect(h.engine.view().tutorial).toBe(B.TUTORIAL_DONE);
  });
});
