/**
 * Pacing guard (docs/DESIGN_V3.md, "Economy targets", and DESIGN_V4.md, "Levels"): an average active
 * player is simulated on the real engine for thirty hours. If a number in balance.ts, catalog.ts or
 * rewards.ts moves the pace outside the targets, this fails.
 */
import { describe, expect, it } from 'vitest';
import { HAMMERS } from '../src/data/catalog';
import { simulate } from './pacing';

const HOURS = 30;

/** Minutes of play at which each place should open. */
const PLACES: Record<number, [number, number]> = {
  2: [8, 12], 3: [35, 50], 4: [78, 108], 5: [150, 198], 6: [240, 300], 7: [360, 450], 8: [540, 660],
};

describe('pacing for an average player', () => {
  const r = simulate({ hours: HOURS });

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
  });

  it('never puts up a longer wall than the game did before v4', () => {
    // v3, same player: 7 to 15 minutes while the places open, 90 to 150 minutes in the thirty hours.
    expect(r.brokeByHour11, 'minutes with nothing affordable, first eleven hours').toBeLessThanOrEqual(15);
    expect(r.longestBroke, 'minutes with nothing affordable, thirty hours').toBeLessThanOrEqual(45);
  });

  it('meets the Power maximum now and then, never for long', () => {
    expect(r.capped.times).toBeGreaterThanOrEqual(2);
    expect(r.capped.total, 'minutes at the maximum in all').toBeGreaterThanOrEqual(10);
    expect(r.capped.total, 'minutes at the maximum in all').toBeLessThanOrEqual(90);
    expect(r.capped.longest, 'longest minutes at the maximum').toBeLessThanOrEqual(30);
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
    expect(r.shardsAtHour10).toBeLessThanOrEqual(13);
  });
});

describe('digging against cracking', () => {
  it.each([12345, 31337])('never leaves a ten-hour player poorer (seed %i)', (seed) => {
    const without = simulate({ hours: 10, seed, digs: false });
    const dug = simulate({ hours: 10, seed });
    expect(dug.end.lifetime).toBeGreaterThanOrEqual(without.end.lifetime);
    expect(dug.end.tier).toBeGreaterThanOrEqual(without.end.tier);
  });
});

describe('pacing for a sharp player', () => {
  it('is faster, but still takes hours', () => {
    const r = simulate({ hours: 8, aim: 0.06 });
    expect(r.tierAt[8] ?? Infinity).toBeGreaterThan(360);
    expect(r.tierAt[4]).toBeGreaterThan(45);
    expect(r.capped.longest).toBeLessThanOrEqual(30);
  });
});
