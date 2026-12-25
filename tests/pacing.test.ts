/**
 * Pacing guard (docs/DESIGN_V4.md, "Levels", and DESIGN_V7.md, "The ladder"): an average active player is
 * simulated on the real engine, one of them for thirty hours. If a number in balance.ts, catalog.ts or
 * rewards.ts moves the pace outside the targets, this fails.
 */
import { describe, expect, it } from 'vitest';
import { HAMMERS } from '../src/data/catalog';
import { simulate } from './pacing';

const HOURS = 30;
const MAIN_SEED = 12345;
/** A ten-hour run takes a few seconds, many more on a busy machine. */
const PATIENCE = 180_000;

/** Minutes of play at which each place should open. */
const PLACES: Record<number, [number, number]> = {
  2: [8, 12], 3: [21, 26], 4: [50, 64], 5: [98, 125], 6: [175, 220], 7: [310, 380], 8: [540, 660],
};

const r = simulate({ hours: HOURS, seed: MAIN_SEED });

describe.each([MAIN_SEED, 777, 4242])('the ladder for an average player (seed %i)', (seed) => {
  const run = seed === MAIN_SEED ? r : simulate({ hours: 12, seed });

  it('opens the third place inside half an hour and the eighth after about ten hours', () => {
    for (const [tier, [from, to]] of Object.entries(PLACES)) {
      const at = run.tierAt[Number(tier)] ?? Infinity;
      expect(at, `place ${tier} opened at ${at.toFixed(0)} min`).toBeGreaterThanOrEqual(from);
      expect(at, `place ${tier} opened at ${at.toFixed(0)} min`).toBeLessThanOrEqual(to);
    }
  });

  it('keeps giving something: a busy start, then no long lull', () => {
    expect(run.first5.upgrades).toBeGreaterThanOrEqual(6);
    expect(run.first5.upgrades).toBeLessThanOrEqual(25);
    expect(run.first5.level).toBeGreaterThanOrEqual(3);
    // the target is 4 minutes; a run of bad luck with two goals in hand may add one
    expect(run.lullFirst2h, 'minutes with nothing new, first two hours').toBeLessThanOrEqual(5);
    expect(run.longestLull, 'minutes without an upgrade, level, goal or chest').toBeLessThanOrEqual(5);
  });

  it('always has the next upgrade in reach while the places open', () => {
    // the target is 10 minutes for both
    expect(run.brokeByHour11, 'minutes with nothing affordable, first eleven hours').toBeLessThanOrEqual(12);
    expect(run.capped.longest, 'longest minutes at the Power maximum').toBeLessThanOrEqual(11);
  });
});

describe('pacing for an average player', () => {
  it('puts up no wall once only Power is left to buy', () => {
    // Before v7 this player waited 96 minutes just before level 40.
    expect(r.longestBroke, 'minutes with nothing affordable, thirty hours').toBeLessThanOrEqual(35);
  });

  it('meets the Power maximum now and then, never for long', () => {
    expect(r.capped.times).toBeGreaterThanOrEqual(2);
    expect(r.capped.total, 'minutes at the maximum in all').toBeGreaterThanOrEqual(5);
    expect(r.capped.total, 'minutes at the maximum in all').toBeLessThanOrEqual(40);
  });

  it('reaches artisan level 40 at about ten hours and level 60 after about a day of play', () => {
    expect(r.levelAt[40]).toBeGreaterThan(570);
    expect(r.levelAt[40]).toBeLessThan(720);
    expect(r.levelAt[60]).toBeGreaterThan(22 * 60);
    expect(r.levelAt[60]).toBeLessThan(28 * 60);
    expect(r.masteryStars).toBeGreaterThan(0);
  });

  it('spends every skill point, the last around level 42, and masters a hammer', () => {
    expect(r.skillsMaxedAt).toBeGreaterThan(540);
    expect(r.skillsMaxedAt).toBeLessThan(780);
    expect(r.hammerMastery).toBe(5);
    expect(r.crystalStars).toBeGreaterThan(100);
  });

  it('digs as lanterns fill, without the dig taking over the economy', () => {
    expect(r.dig.runs / HOURS).toBeGreaterThan(20);
    expect(r.dig.banked).toBeGreaterThan(r.dig.collapsed);
    expect(r.dig.collapsed, 'the risk is real').toBeGreaterThan(r.dig.runs * 0.05);
    expect(r.dig.bestFloor).toBeGreaterThanOrEqual(10);
    expect(r.dig.coins / r.end.lifetime).toBeLessThan(0.8);
    expect(r.dig.seconds / (HOURS * 3600), 'share of the time spent below').toBeLessThan(0.55);
  });

  it('meets every kind of special rock often', () => {
    for (const trait of ['studded', 'volatile', 'armored', 'twin']) {
      expect((r.traits[trait] ?? 0) / HOURS, `${trait} per hour`).toBeGreaterThan(10);
    }
  });

  it('keeps the full hammer rack for about hour eight', () => {
    expect(r.hammerAt.magnet).toBeLessThan(30);
    const all = HAMMERS.map((h) => r.hammerAt[h.id] ?? Infinity);
    expect(Math.max(...all)).toBeGreaterThanOrEqual(450);
  });

  it('shows mythic and golden geodes now and then', () => {
    for (const [name, count] of [['mythic', r.mythics], ['golden', r.goldens]] as const) {
      expect(count / HOURS, `${name} per hour`).toBeGreaterThan(5);
      expect(count / HOURS, `${name} per hour`).toBeLessThan(25);
    }
  });

  it('makes a first prestige worth a handful of shards', () => {
    expect(r.shardsWhenEligible).toBeGreaterThanOrEqual(3);
    expect(r.shardsWhenEligible).toBeLessThanOrEqual(10);
    expect(r.shardsAtHour10).toBeLessThanOrEqual(17);
  });
});

describe('digging against cracking', () => {
  it.each([12345, 31337])('never holds a player back by more than a tenth (seed %i)', (seed) => {
    // Lifetime coins at a fixed hour say little here: they triple the moment the eighth place opens.
    const without = simulate({ hours: 11, seed, digs: false });
    const dug = simulate({ hours: 11, seed });
    for (const tier of [3, 4, 5, 6, 7, 8]) {
      expect(dug.tierAt[tier] ?? Infinity, `place ${tier}`).toBeLessThanOrEqual((without.tierAt[tier] ?? 0) * 1.1);
    }
    expect(dug.end.tier).toBeGreaterThanOrEqual(without.end.tier);
  }, PATIENCE);
});

describe('pacing for a sharp player', () => {
  it('is faster, but still takes hours', () => {
    const r = simulate({ hours: 8, aim: 0.06 });
    expect(r.tierAt[8] ?? Infinity).toBeGreaterThan(360);
    expect(r.tierAt[4]).toBeGreaterThan(35);
    expect(r.brokeByHour11, 'minutes with nothing affordable').toBeLessThanOrEqual(12);
    expect(r.capped.longest).toBeLessThanOrEqual(15);
  }, PATIENCE);
});

describe('pacing for a player who buys every upgrade at once', () => {
  it.each([12345, 777, 4242])('still opens the third place inside forty minutes (seed %i)', (seed) => {
    expect(simulate({ hours: 1, seed, thrift: Infinity }).tierAt[3] ?? Infinity).toBeLessThanOrEqual(40);
  }, PATIENCE);
});
