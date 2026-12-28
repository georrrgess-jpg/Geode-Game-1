/** What the game asks for: one thing on the goal bar, one badge on the stage, one dot in the dock. */
import { describe, expect, it } from 'vitest';
import { firstGoal, NEW_GAME } from '../src/game/firstGoals';
import { askRest, BORROW, createBarPicker, dockOffers, forgetAsks, QUIET_SECONDS, RANK, stageBadge, visit } from '../src/ui/ask';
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

  it('keeps an egg that is ready up until it is hatched', () => {
    const bar = createBarPicker();
    for (let i = 0; i < 200; i++) expect(bar.pick([goal, { id: 'egg-1', rank: RANK.egg }], 0.1)!.id).toBe('egg-1');
  });
});

describe('the first ten goals', () => {
  it('come one at a time to a new game, in the order that teaches it', () => {
    const h = setup({ tips: [NEW_GAME, 'v7-show-fortune', 'v7-show-chest'] });
    const s = h.engine.state() as SaveState;
    const now = (): string | undefined => firstGoal(s)?.id;
    expect(now()).toBe('crack');
    for (let i = 0; i < 3; i++) crack(h, 'GOOD');
    expect(now()).toBe('power');
    s.hammerLevel = 2;
    expect(now()).toBe('perfect');
    crack(h);
    expect(now()).toBe('streak');
    s.records.bestStreak = 3;
    s.discovered = { 'chalk-quartz': 1, 'dawn-star': 1 };
    expect(now()).toBe('crystals');
    s.discovered = { ...s.discovered, 'dew-prism': 1 };
    expect(now()).toBe('fortune');
    s.luckLevel = 2;
    s.artisanLevel = 2;
    expect(now()).toBe('level');
    s.artisanLevel = 3;
    expect(firstGoal(s)).toMatchObject({ id: 'pip', title: "Claim Pip's egg" });
    h.engine.claimLevel(3);
    expect(firstGoal(s)).toMatchObject({ id: 'pip', title: "Warm Pip's egg" });
    s.buddies.eggs[0]!.rocks = 15;
    h.engine.hatch();
    expect(now()).toBe('chest');
    s.chestsReady = 1;
    h.engine.openChest();
    expect(now()).toBeUndefined();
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
    const h = setup({ artisanLevel: 5, gems: 260, dailyLast: TODAY, vault: { ...setup().engine.state().vault, keys: 6 } });
    const { engine } = h;
    expect(dockOffers(engine.state(), engine.costs().nextTier).map((o) => o.key)).toEqual(['skills', 'shop']);
    expect(askRest(engine, 0.1)).toMatchObject({ dock: 'skills', vault: true });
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
    visit('goals', h.engine);
    expect(askRest(h.engine, 0.1).dock).not.toBe('goals');
    day[0]!.claimed = true; // one collected: that is no news
    expect(askRest(h.engine, 0.1).dock).not.toBe('goals');
    s.pass.xp = 300; // a prize of the pass came: that is
    expect(askRest(h.engine, 0.1).dock).toBe('goals');
    forgetAsks();
  });
});
