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
const SEEDS = [MAIN_SEED, 777, 4242];
/** A ten-hour run takes a few seconds, many more on a busy machine. */
const PATIENCE = 180_000;

/**
 * Minutes of play at which each place should open. The third may come a little early: at a price that holds
 * this player back until minute 21, one who buys everything at once would wait up to 56 minutes for it.
 */
const PLACES: Record<number, [number, number]> = {
  2: [8, 12], 3: [19, 26], 4: [50, 64], 5: [98, 125], 6: [175, 220], 7: [310, 380], 8: [540, 660],
};

const runs = new Map(SEEDS.map((seed) => [seed, simulate({ hours: seed === MAIN_SEED ? HOURS : 12, seed })]));
const r = runs.get(MAIN_SEED)!;

describe.each(SEEDS)('the ladder for an average player (seed %i)', (seed) => {
  const run = runs.get(seed)!;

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

  it('pays a steady stream of vault keys: fewer than before version 8', () => {
    const hours = run.keysByHour.slice(0, 12);
    const total = (h: Record<string, number>): number => Object.values(h).reduce((a, b) => a + b, 0);
    const all = hours.reduce((n, h) => n + total(h), 0) / 12;
    // 28.5 an hour planned, Titans beaten as they wake included
    expect(all, 'keys an hour over twelve hours').toBeGreaterThanOrEqual(26);
    expect(all, 'keys an hour over twelve hours').toBeLessThanOrEqual(31);
    for (const h of hours) expect(total(h)).toBeGreaterThanOrEqual(12);
  });

  it('always has the next upgrade in reach while the places open', () => {
    // the target is 10 minutes for both
    expect(run.brokeByHour11, 'minutes with nothing affordable, first eleven hours').toBeLessThanOrEqual(12);
    expect(run.capped.longest, 'longest minutes at the Power maximum').toBeLessThanOrEqual(11);
  });
});

describe('a beginner who buys what the cards invite to', () => {
  // wide of the green, and no dig: it opens at the third place. Above this share a card stays quiet (balance.ts, tooDear)
  it.each([...SEEDS, 99, 2024])('opens the second place within twenty minutes (seed %i)', (seed) => {
    expect(simulate({ hours: 0.5, aim: 0.18, thrift: 0.08, digs: false, seed }).tierAt[2] ?? Infinity).toBeLessThanOrEqual(20);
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
  it('opens the places about as fast as cracking alone', () => {
    // Luck moves one pair of runs apart by a tenth either way, so the average is what counts.
    const without = SEEDS.map((seed) => simulate({ hours: 11, seed, digs: false }));
    for (const tier of [3, 4, 5, 6, 7, 8]) {
      const later = SEEDS.map((seed, i) => (runs.get(seed)!.tierAt[tier] ?? Infinity) / (without[i]!.tierAt[tier] ?? 660));
      expect(Math.max(...later), `place ${tier}, digging against not`).toBeLessThanOrEqual(1.15);
      expect(later.reduce((sum, x) => sum + x, 0) / later.length, `place ${tier} on average`).toBeLessThanOrEqual(1.08);
    }
  }, PATIENCE);
});

describe('pacing without a buddy perk', () => {
  it.each(SEEDS)('keeps the same ladder when no egg is ever hatched (seed %i)', (seed) => {
    const run = simulate({ hours: 11, seed, company: 'none' });
    for (const [tier, [from, to]] of Object.entries(PLACES)) {
      const at = run.tierAt[Number(tier)] ?? Infinity;
      expect(at, `place ${tier} opened at ${at.toFixed(0)} min`).toBeGreaterThanOrEqual(from);
      expect(at, `place ${tier} opened at ${at.toFixed(0)} min`).toBeLessThanOrEqual(to);
    }
    expect(run.lullFirst2h, 'minutes with nothing new, first two hours').toBeLessThanOrEqual(5);
    expect(run.brokeByHour11, 'minutes with nothing affordable, first eleven hours').toBeLessThanOrEqual(12);
    expect(run.capped.longest, 'longest minutes at the Power maximum').toBeLessThanOrEqual(11);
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
  // Ten seeds, as luck moves this player by ten minutes. About one in fifteen still waits longer: a Buddy step at
  // 730K comes just before the place, and Power's next steps right after it.
  it.each([12345, 777, 4242, 7, 42, 99, 1001, 2024, 2718, 31337])('still opens the third place inside forty minutes (seed %i)', (seed) => {
    const at = simulate({ hours: 0.75, seed, thrift: Infinity }).tierAt[3] ?? Infinity;
    expect(at, `place 3 opened at ${at.toFixed(1)} min`).toBeLessThanOrEqual(40);
  }, PATIENCE);
});
