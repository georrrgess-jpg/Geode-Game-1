/** What the game asks for: one thing on the goal bar, one badge on the stage, one dot in the dock. */
import { describe, expect, it } from 'vitest';
import { getTier } from '../src/data/catalog';
import { goalFor } from '../src/data/rewards';
import { FIRST_DONE, firstGoal, LADDER, NEW_GAME, onBoard, SHOW_ALL } from '../src/game/firstGoals';
import { askRest, BORROW, createBarPicker, dockOffers, forgetAsks, fullRow, GOAL_REST, QUIET_SECONDS, RANK, stageBadge, visit } from '../src/ui/ask';
import { goalNow } from '../src/ui/goalNow';
import { questsFor } from '../src/pass/data';
import type { SaveState } from '../src/shared/types';
import { crack, setup, T0 } from './harness';

/** The harness's day: today's gift has been had. */
const TODAY = new Date(T0).toLocaleDateString('sv-SE');

const goal = { id: 'goal', rank: RANK.goal };

describe('the goal bar', () => {
  it('keeps the order: lesson, a place to travel to, a Titan, an egg, a goal, a level', () => {
    const all = [{ id: 'level', rank: RANK.level }, goal, { id: 'egg', rank: RANK.egg }, { id: 'titan', rank: RANK.place + 5 }, { id: 'place', rank: RANK.place }, { id: 'lesson', rank: RANK.lesson }];
    const seen: string[] = [];
    while (all.length) {
      const { id } = createBarPicker().pick(all, 0.1)!;
      seen.push(id);
      all.splice(all.findIndex((c) => c.id === id), 1);
    }
    expect(seen).toEqual(['lesson', 'place', 'titan', 'egg', 'goal', 'level']);
  });

  it('lends itself to news for six seconds, once', () => {
    const bar = createBarPicker();
    const titan = { id: 'titan-2-1', rank: RANK.place + 5 };
    let held = 0;
    for (let i = 0; i < 1000; i++) if (bar.pick([titan, goal], 0.1)!.id === titan.id) held += 0.1;
    expect(held).toBeGreaterThan(BORROW - 0.2);
    expect(held).toBeLessThanOrEqual(BORROW + 0.2);
    expect(bar.pick([{ ...titan, id: 'titan-3-1' }, goal], 0.1)!.id).toBe('titan-3-1');
  });

  it('names a place that can be paid for once, then a Titan and the goal have their turns', () => {
    const bar = createBarPicker();
    const all = [{ id: 'place-7', rank: RANK.place }, { id: 'titan-6-1', rank: RANK.place + 5 }, goal];
    const held: Record<string, number> = {};
    for (let i = 0; i < 900; i++) {
      const { id } = bar.pick(all, 0.1)!;
      held[id] = (held[id] ?? 0) + 0.1;
    }
    expect(held['place-7']).toBeLessThanOrEqual(BORROW + 0.2);
    expect(held['titan-6-1']).toBeGreaterThan(BORROW - 0.2);
    expect(held.goal).toBeGreaterThan(70);
  });

  it('does not count what nobody could see, and keeps what stays', () => {
    const bar = createBarPicker();
    const titan = { id: 'titan-1-1', rank: RANK.place + 5 };
    for (let i = 0; i < 500; i++) bar.pick([titan, goal], 0); // a scene lies over the bench
    expect(bar.pick([titan, goal], 0.1)!.id).toBe(titan.id);
    for (let i = 0; i < 500; i++) expect(bar.pick([{ ...titan, stays: true }, goal], 0.1)!.id).toBe(titan.id);
  });

  it('takes a line away that has been up long enough, but none that stays', () => {
    const bar = createBarPicker();
    const titan = { id: 'titan-2-1', rank: RANK.place + 5 };
    expect(bar.pick([titan, goal], 0.1)!.id).toBe(titan.id);
    bar.enough();
    expect(bar.pick([titan, goal], 0)!.id).toBe('goal');
    const egg = { id: 'egg-1', rank: RANK.egg };
    expect(bar.pick([egg, goal], 0.1)!.id).toBe('egg-1');
    bar.enough();
    expect(bar.pick([egg, goal], 0.1)!.id).toBe('egg-1');
  });

  it('gives the goal its time between two pieces of news', () => {
    const bar = createBarPicker();
    const all = [{ id: 'titan-2-1', rank: RANK.place + 5 }, { id: 'level-9', rank: RANK.prize }, goal];
    const seen: string[] = [];
    for (let i = 0; i < 600; i++) seen.push(bar.pick(all, 0.1)!.id);
    expect(seen[0]).toBe('titan-2-1');
    const between = seen.indexOf('level-9') - seen.lastIndexOf('titan-2-1');
    expect(between).toBeGreaterThan(GOAL_REST * 10 - 5);
    expect(seen.slice(0, 40).every((id) => id === 'titan-2-1')).toBe(true);
    // a place that can be paid for and a new piece of the game do not wait
    expect(bar.pick([...all, { id: 'new-dig', rank: RANK.news }], 0.1)!.id).toBe('new-dig');
    expect(bar.pick([...all, { id: 'place-4', rank: RANK.place }], 0.1)!.id).toBe('place-4');
  });

  it('keeps an egg that is ready up until it is hatched', () => {
    const bar = createBarPicker();
    for (let i = 0; i < 200; i++) expect(bar.pick([goal, { id: 'egg-1', rank: RANK.egg }], 0.1)!.id).toBe('egg-1');
  });
});

describe('the goal on the bar', () => {
  it('gives way to another one after twenty rocks without a step', () => {
    const h = setup({ tips: [NEW_GAME, SHOW_ALL, FIRST_DONE], unlockedTier: 3, artisanLevel: 12, tutorial: 999 });
    const s = h.engine.state() as SaveState;
    const at = (): number => goalNow(h.engine).goal!.slot;
    const first = at();
    s.totalCracks += 19;
    expect(at()).toBe(first);
    s.totalCracks += 1;
    const second = at();
    expect(second).not.toBe(first);
    for (let i = 0; i < 19; i++) {
      s.totalCracks += 1;
      expect(at()).toBe(second); // and it does not jump back
    }
  });

  it('stays with the second place once Power is dear, also after a level lifts its limit', () => {
    const at = (over: Partial<SaveState>) => goalNow(setup({ tips: [NEW_GAME, SHOW_ALL, FIRST_DONE], tutorial: 999, coins: 35_000, ...over }).engine).first;
    expect(at({ artisanLevel: 4, hammerLevel: 15 })).toMatchObject({ id: 'place', have: 35_000 });
    expect(at({ artisanLevel: 5, hammerLevel: 15 })).toMatchObject({ id: 'place', have: 35_000 });
    expect(at({ artisanLevel: 5, hammerLevel: 20 })).toMatchObject({ id: 'place' });
    expect(at({ artisanLevel: 3, hammerLevel: 8 })).toBeNull();
    expect(at({ artisanLevel: 5, hammerLevel: 15, unlockedTier: 2 })).toBeNull();
  });

  it('never is an upgrade that is dear next to the second place', () => {
    const at = (levels: Partial<SaveState>, tips: string[]) => goalNow(setup({ tips: [NEW_GAME, SHOW_ALL, ...tips], artisanLevel: 5, tutorial: 999, ...levels }).engine);
    expect(at({ luckLevel: 1 }, ['v8-now-fortune-1']).first!.id).toBe('fortune');
    expect(at({ luckLevel: 9 }, ['v8-now-fortune-9']).first!.id).toBe('place');
    const upgrades = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].find((i) => goalFor(i, 1).type === 'upgrade')!;
    const goals = [upgrades, 900, 901].map((index) => ({ index, tier: 1, progress: 0 }));
    expect(at({ goals }, [FIRST_DONE]).goal!.slot).toBe(0);
    expect(at({ goals, hammerLevel: 20, luckLevel: 12, chiselLevel: 8 }, [FIRST_DONE]).goal!.slot).not.toBe(0);
  });

  it('is the next place while Power waits for a level, in a new game', () => {
    const h = setup({ tips: [NEW_GAME, SHOW_ALL, FIRST_DONE], artisanLevel: 4, hammerLevel: 15, tutorial: 999 });
    expect(goalNow(h.engine).first).toMatchObject({ id: 'place', title: 'Save for Basalt Cliffs', need: getTier(2).unlockCost });
    (h.engine.state() as SaveState).tips = [SHOW_ALL, FIRST_DONE];
    expect(goalNow(h.engine).first).toBeNull();
  });
});

describe('what is on the board', () => {
  const on = (piece: string, ...tips: string[]): boolean => onBoard({ tips }, piece);

  it('keeps for every older game what it had', () => {
    for (const piece of ['levels', 'gift', 'hammers', 'vault', 'dig']) {
      expect(on(piece)).toBe(true); // begun before pieces came one by one
      expect(on(piece, NEW_GAME, LADDER, SHOW_ALL)).toBe(true); // the lesson was skipped
      expect(on(piece, NEW_GAME, LADDER)).toBe(false);
    }
    // the version before: levels and the gift were open from the start, the Vault and the hammers came as one
    expect([on('levels', NEW_GAME), on('gift', NEW_GAME), on('hammers', NEW_GAME), on('vault', NEW_GAME)]).toEqual([true, true, false, false]);
    expect([on('hammers', NEW_GAME, 'v7-show-vault'), on('vault', NEW_GAME, 'v7-show-vault')]).toEqual([true, true]);
  });

  it('lets the Vault and the hammers come apart in a new one', () => {
    expect([on('vault', NEW_GAME, LADDER, 'v7-show-keys'), on('hammers', NEW_GAME, LADDER, 'v7-show-keys')]).toEqual([true, false]);
    expect([on('vault', NEW_GAME, LADDER, 'v7-show-hammers'), on('hammers', NEW_GAME, LADDER, 'v7-show-hammers')]).toEqual([false, true]);
  });
});

describe('a full row of crystals', () => {
  it('asks first of all prizes until its bonus is taken', () => {
    const h = setup({ tips: [NEW_GAME, SHOW_ALL, FIRST_DONE], artisanLevel: 12, unlockedTier: 3 });
    const s = h.engine.state() as SaveState;
    expect(fullRow(s)).toBeUndefined();
    s.discovered = Object.fromEntries(getTier(1).crystalIds.map((id) => [id, 1]));
    expect(fullRow(s)).toBe(1);
    expect(dockOffers(s, null, { pass: 2, gift: true, finds: 0, prestige: false })[0]!.key).toBe('shelf');
    s.shelfClaimed = [1];
    expect(fullRow(s)).toBeUndefined();
  });
});

describe('the first ten goals', () => {
  const HERE = [NEW_GAME, 'v7-show-fortune', 'v7-show-chest'];
  const look = (s: Pick<SaveState, never>): string | undefined => firstGoal(s as SaveState)?.id;

  it('do not ask for rocks again after a lesson that ended on five', () => {
    const h = setup({ tips: HERE });
    const s = h.engine.state() as SaveState;
    s.tips = [NEW_GAME];
    s.totalCracks = 7;
    crack(h, 'GOOD');
    expect(look(s)).toBe('power');
  });

  it('come one at a time to a new game, in the order that teaches it', () => {
    const h = setup({ tips: HERE, coins: 1e6 });
    const s = h.engine.state() as SaveState;
    const now = (): string | undefined => look(s);
    h.engine.buyHammer(); // before its turn: that is not what the goal will ask for
    expect(now()).toBe('crack');
    for (let i = 0; i < 3; i++) crack(h, 'GOOD');
    expect(firstGoal(s)).toMatchObject({ id: 'power', have: 0 });
    h.engine.buyHammer();
    expect(now()).toBe('perfect');
    crack(h);
    expect(firstGoal(s)).toMatchObject({ id: 'streak', have: 0, need: 3 });
    crack(h);
    expect(firstGoal(s)!.have).toBe(1);
    s.discovered = { 'chalk-quartz': 1, 'dawn-star': 1 };
    for (let i = 0; i < 9 && now() === 'streak'; i++) crack(h);
    // crystals and rare finds that are there already need not be found again
    s.discovered = { 'chalk-quartz': 1, 'dawn-star': 1, 'dew-prism': 1 };
    crack(h, 'GOOD');
    expect(now()).toBe('fortune');
    h.engine.buyLuck();
    if (now() === 'rare') crack(h, 'GOOD');
    if (s.artisanLevel < 3) {
      expect(now()).toBe('level');
      s.artisanLevel = 3;
      crack(h, 'GOOD');
    }
    expect(firstGoal(s)).toMatchObject({ id: 'pip', title: "Claim Pip's egg" });
    h.engine.claimLevel(3);
    expect(firstGoal(s)).toMatchObject({ id: 'pip', title: "Warm Pip's egg" });
    s.buddies.eggs[0]!.rocks = 15;
    expect(firstGoal(s)).toMatchObject({ id: 'pip', title: "Hatch Pip's egg", have: 0, need: 1 });
    h.engine.hatch();
    expect(now()).toBe('chest');
    s.chestsReady = 1;
    h.engine.openChest();
    expect(now()).toBeUndefined();
    expect(s.tips).toContain(FIRST_DONE);
    expect(s.tips.filter((t) => /^v8-(did|now)-/.test(t))).toEqual([]);
  });

  it('keep their place over a reload and do not count what came before they were shown', () => {
    const h = setup({ tips: HERE, hammerLevel: 4 });
    for (let i = 0; i < 3; i++) crack(h, 'GOOD');
    expect(look(h.engine.state())).toBe('power');
    h.engine.flush();
    h.reload();
    expect(look(h.engine.state())).toBe('power');
  });

  it('are over for a save that is past them, and never come back', () => {
    for (const past of [{ totalShards: 2 }, { unlockedTier: 3 }, { totalCracks: 900 }]) {
      const h = setup({ tips: HERE, ...past });
      crack(h);
      expect(firstGoal(h.engine.state()), JSON.stringify(past)).toBeNull();
    }
    const h = setup({ tips: [...HERE, FIRST_DONE], unlockedTier: 9, totalCracks: 5000, lifetimeCoins: 1e12, hammerLevel: 30 });
    expect(h.engine.prestige()).toBeTruthy();
    crack(h);
    expect(h.engine.state().hammerLevel).toBeLessThan(5);
    expect(firstGoal(h.engine.state())).toBeNull();
  });

  it('never come to a game that is already going, nor in the lesson', () => {
    expect(firstGoal(setup({ totalCracks: 300 }).engine.state())).toBeNull();
    expect(firstGoal(setup({ tips: [NEW_GAME], tutorial: 2 }).engine.state())).toBeNull();
  });
});

describe('the badge and the dot', () => {
  it('names the fuller one, when it is full or has waited ten minutes', () => {
    expect(stageBadge(2, 4, 0)).toBeNull();
    expect(stageBadge(3, 4, 0)).toBe('chest');
    expect(stageBadge(2, 5, 0)).toBe('dig');
    expect(stageBadge(1, 0, QUIET_SECONDS)).toBe('chest');
    expect(stageBadge(0, 0, QUIET_SECONDS)).toBeNull();
  });

  it('says nothing of a button that has not arrived yet', () => {
    const h = setup({ artisanLevel: 5, gems: 260, tips: [NEW_GAME, 'v7-show-vault'], chestsReady: 3 });
    const { engine } = h;
    expect(dockOffers(engine.state(), engine.costs().nextTier).map((o) => o.key)).toEqual(['shop']);
    expect(askRest(engine, 0.1).stage).toBeNull();
    forgetAsks();
  });

  it('shows one dot where a tap gives something, and takes it away after a visit', () => {
    forgetAsks();
    const h = setup({ artisanLevel: 5, gems: 260, vault: { ...setup().engine.state().vault, keys: 6 } });
    const { engine } = h;
    expect(dockOffers(engine.state(), engine.costs().nextTier).map((o) => o.key)).toEqual(['skills', 'shop']);
    expect(askRest(engine, 0.1)).toMatchObject({ dock: 'goals' }); // the daily gift
    visit('goals', engine);
    expect(askRest(engine, 0.1)).toMatchObject({ dock: 'skills', dockCount: '4', vault: true });
    visit('skills', engine);
    expect(askRest(engine, 0.1).dock).toBe('shop');
    visit('shop', engine);
    visit('vault', engine);
    expect(askRest(engine, 0.1)).toMatchObject({ dock: null, vault: false });
    forgetAsks();
  });

  it('puts what can be collected first, and lights the Goals dot again only for more of it', () => {
    forgetAsks();
    const day = questsFor('2026-01-02', () => true).map((q, i) => ({ id: q.id, progress: i < 2 ? q.target : 0, claimed: false }));
    const h = setup({ artisanLevel: 5, gems: 260 });
    const s = h.engine.state() as SaveState;
    s.pass = { ...s.pass, xp: 0, daily: day };
    s.dailyLast = TODAY;
    const marks = (): string[] => dockOffers(s, null).map((o) => o.mark);
    expect(marks()[0]).toBe('goals-2');
    expect(dockOffers(s, null)[0]!.count).toBe(2);
    visit('goals', h.engine);
    expect(askRest(h.engine, 0.1).dock).not.toBe('goals');
    day[0]!.claimed = true; // one collected: that is no news
    expect(askRest(h.engine, 0.1).dock).not.toBe('goals');
    s.pass.xp = 300; // a prize of the pass came: that is
    expect(askRest(h.engine, 0.1).dock).toBe('goals');
    forgetAsks();
  });

  it('counts the daily gift, the pass, fresh finds and Prestige too, each until the visit', () => {
    const s = setup().engine.state();
    const also = { pass: 0, gift: false, finds: 0, prestige: false };
    const one = (more: Partial<typeof also>) => dockOffers(s, null, { ...also, ...more })[0];
    expect(one({})).toBeUndefined();
    expect(one({ gift: true })).toMatchObject({ key: 'goals', count: 0 });
    expect(one({ pass: 2 })).toMatchObject({ key: 'goals', count: 2 });
    expect(one({ finds: 1 })?.key).toBe('shelf');
    expect(one({ prestige: true })?.key).toBe('map');
    forgetAsks();
    const { engine } = setup();
    visit('goals', engine);
    expect(askRest(engine, 0.1).dock).toBeNull();
    (engine.state() as SaveState).discovered = { 'chalk-quartz': 1 };
    expect(askRest(engine, 0.1).dock).toBe('shelf');
    visit('shelf', engine);
    expect(askRest(engine, 0.1).dock).toBeNull();
    forgetAsks();
  });
});
