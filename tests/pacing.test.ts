/**
 * Pacing guard (docs/DESIGN_V3.md, "Economy targets"): an average active player is simulated on the
 * real engine for eleven hours. If a number in balance.ts, catalog.ts or rewards.ts moves the pace
 * outside the targets, this fails.
 */
import { describe, expect, it } from 'vitest';
import { HAMMERS } from '../src/data/catalog';
import { simulate } from './pacing';

/** Minutes of play at which each place should open. */
const PLACES: Record<number, [number, number]> = {
  2: [8, 12], 3: [35, 50], 4: [78, 108], 5: [150, 198], 6: [240, 300], 7: [360, 450], 8: [540, 660],
};

describe('pacing for an average player', () => {
  const r = simulate({ hours: 11 });
  const hours = 11;

  it('opens the eight places over about ten hours', () => {
    for (const [tier, [from, to]] of Object.entries(PLACES)) {
      const at = r.tierAt[Number(tier)] ?? Infinity;
      expect(at, `place ${tier} opened at ${at.toFixed(0)} min`).toBeGreaterThanOrEqual(from);
      expect(at, `place ${tier} opened at ${at.toFixed(0)} min`).toBeLessThanOrEqual(to);
    }
  });

  it('keeps giving something: a busy start, then no long lull', () => {
    expect(r.first5.upgrades).toBeGreaterThanOrEqual(6);
    expect(r.first5.upgrades).toBeLessThanOrEqual(25);
    expect(r.first5.level).toBeGreaterThanOrEqual(3);
    expect(r.longestLull, 'minutes without an upgrade, level, goal or chest').toBeLessThanOrEqual(4);
    expect(r.longestBroke, 'minutes with nothing affordable').toBeLessThanOrEqual(10);
  });

  it('reaches artisan level 40 near the end, not long before', () => {
    expect(r.levelAt[40]).toBeGreaterThan(570);
    expect(r.levelAt[40]).toBeLessThan(720);
  });

  it('keeps the full hammer rack for about hour eight', () => {
    expect(r.hammerAt.magnet).toBeLessThan(30);
    const all = HAMMERS.map((h) => r.hammerAt[h.id] ?? Infinity);
    expect(Math.max(...all)).toBeGreaterThanOrEqual(460);
  });

  it('shows mythic and golden geodes now and then', () => {
    for (const [name, count] of [['mythic', r.mythics], ['golden', r.goldens]] as const) {
      expect(count / hours, `${name} per hour`).toBeGreaterThan(5);
      expect(count / hours, `${name} per hour`).toBeLessThan(25);
    }
  });

  it('makes a first prestige worth a handful of shards', () => {
    expect(r.shardsWhenEligible).toBeGreaterThanOrEqual(3);
    expect(r.shardsWhenEligible).toBeLessThanOrEqual(10);
    expect(r.shardsAtHour10).toBeLessThanOrEqual(13);
  });
});

describe('pacing for a sharp player', () => {
  it('is faster, but still takes hours', () => {
    const r = simulate({ hours: 6, aim: 0.06 });
    expect(r.tierAt[8] ?? Infinity).toBeGreaterThan(360);
    expect(r.tierAt[4]).toBeGreaterThan(45);
  });
});
