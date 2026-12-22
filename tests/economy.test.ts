import { describe, expect, it } from 'vitest';
import { CRYSTALS, ERAS, HAMMERS, MAX_TIER, TIERS, getCrystal, getTier } from '../src/data/catalog';
import { chestRewards, dailyRewards, goalFor, levelRewards, rewardLabel } from '../src/data/rewards';
import * as B from '../src/game/balance';
import { formatNum } from '../src/shared/theme';
import type { Rarity } from '../src/shared/types';

/** Small seeded generator so distribution tests are repeatable. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const RARITIES: Rarity[] = ['COMMON', 'RARE', 'EPIC', 'MYTHIC'];

describe('cost curves', () => {
  it('follows the hammer, luck and chisel formulas', () => {
    expect([1, 2, 3, 4, 5].map(B.hammerCost)).toEqual([50, 60, 80, 120, 150]);
    expect([1, 2, 3, 4].map(B.luckCost)).toEqual([100, 150, 200, 300]);
    expect([1, 2, 3, 4].map(B.chiselCost)).toEqual([200, 300, 500, 800]);
    expect(B.chiselUpgradeCost(0)).toBe(200);
    expect(B.chiselUpgradeCost(1)).toBe(300);
    expect(B.upgradeCost('hammer', 2)).toBe(B.hammerCost(2));
    expect(B.upgradeCost('luck', 2)).toBe(B.luckCost(2));
    expect(B.upgradeCost('chisel', 0)).toBe(200);
  });

  it('only ever asks a round price', () => {
    const tag = (n: number): boolean => B.nice(n) === n;
    for (let L = 1; L <= 60; L++) {
      for (const cost of [B.hammerCost(L), B.luckCost(L), B.chiselCost(L), B.xpForLevel(L)]) {
        expect(tag(cost), `price ${cost}`).toBe(true);
      }
    }
    for (const t of TIERS) expect(tag(t.unlockCost) || t.unlockCost === 0).toBe(true);
    expect([1_782, 1_400, 47, 0, -5].map(B.nice)).toEqual([2_000, 1_500, 50, 0, 0]);
  });

  it('rounds coin awards to readable numbers', () => {
    expect([0, 0.2, 7.4, 19, 47, 99, 101, 1_782, 123_456].map(B.niceCoins)).toEqual(
      [0, 1, 7, 19, 45, 100, 100, 1_800, 120_000],
    );
  });

  it('marks every fifth level as a milestone and grows the buddy', () => {
    expect([0, 1, 5, 9, 10].map(B.isMilestone)).toEqual([false, false, true, false, true]);
    expect([0, 4, 5].map(B.nextMilestone)).toEqual([5, 5, 10]);
    expect([0, 4, 5, 10, 15, 20, 90].map(B.buddyForm)).toEqual([0, 0, 1, 2, 3, 4, 4]);
    expect([0, 1, 7, 8, 14, 15].map(B.buddyCount)).toEqual([0, 1, 1, 2, 2, 3]);
  });

  it('rises strictly with level', () => {
    for (let L = 1; L < 60; L++) {
      expect(B.hammerCost(L + 1)).toBeGreaterThan(B.hammerCost(L));
      expect(B.luckCost(L + 1)).toBeGreaterThan(B.luckCost(L));
      expect(B.chiselCost(L + 1)).toBeGreaterThan(B.chiselCost(L));
      expect(B.xpForLevel(L + 1)).toBeGreaterThan(B.xpForLevel(L));
    }
  });

  it('scales hammer value, chisel speed and XP', () => {
    expect(B.hammerValueMult(1)).toBe(1);
    expect(B.hammerValueMult(6)).toBeCloseTo(2.25);
    expect(B.chiselInterval(0)).toBe(0);
    expect(B.chiselInterval(1)).toBeCloseTo(4);
    expect(B.chiselInterval(50)).toBeCloseTo(1);
    expect(B.xpForLevel(1)).toBe(40);
    expect(B.xpForLevel(2)).toBe(50);
  });
});

describe('rarity', () => {
  it('has odds that sum to 1 at every luck level', () => {
    for (let L = 1; L <= 40; L++) {
      for (const hammer of ['standard', 'lucky'] as const) {
        const o = B.rarityOdds(L, hammer);
        expect(RARITIES.reduce((s, r) => s + o[r], 0)).toBeCloseTo(1, 10);
      }
    }
  });

  it('improves non-common odds with luck and the Lucky Gavel', () => {
    const base = B.rarityOdds(1);
    for (const better of [B.rarityOdds(10), B.rarityOdds(1, 'lucky')]) {
      expect(better.COMMON).toBeLessThan(base.COMMON);
      expect(better.RARE).toBeGreaterThan(base.RARE);
      expect(better.EPIC).toBeGreaterThan(base.EPIC);
      expect(better.MYTHIC).toBeGreaterThan(base.MYTHIC);
    }
  });

  it.each([
    [1, 'standard'],
    [8, 'standard'],
    [8, 'lucky'],
  ] as const)('rolls the advertised distribution (luck %i, %s)', (luck, hammer) => {
    const rng = mulberry32(1234 + luck);
    const odds = B.rarityOdds(luck, hammer);
    const counts: Record<Rarity, number> = { COMMON: 0, RARE: 0, EPIC: 0, MYTHIC: 0 };
    const n = 200_000;
    for (let i = 0; i < n; i++) counts[B.rollRarity(rng(), odds)]++;
    for (const r of RARITIES) expect(Math.abs(counts[r] / n - odds[r])).toBeLessThan(0.005);
  });

  it('maps each rarity to its own crystal slots', () => {
    expect([B.rollSlot('COMMON', 0), B.rollSlot('COMMON', 0.99)]).toEqual([0, 1]);
    expect([B.rollSlot('RARE', 0), B.rollSlot('RARE', 0.99)]).toEqual([2, 3]);
    expect(B.rollSlot('EPIC', 0.3)).toBe(4);
    expect(B.rollSlot('MYTHIC', 0.3)).toBe(5);
  });

  it('shows the Fortune card the whole-number chance of a non-common geode', () => {
    expect(B.rarePercent(1)).toBe(24);
    expect(B.rarePercent(10)).toBeGreaterThan(B.rarePercent(1));
    expect(B.rarePercent(1, 'lucky')).toBeGreaterThan(B.rarePercent(1));
  });
});

describe('mastery', () => {
  it('awards stars at 0, 10, 30, 75 and 150 cracks', () => {
    const at = [0, 9, 10, 29, 30, 74, 75, 149, 150, 10_000];
    expect(at.map(B.masteryStars)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  });

  it('multiplies value by 15% per extra star', () => {
    [1, 1.15, 1.3, 1.45, 1.6].forEach((mult, i) => expect(B.masteryMult(i + 1)).toBeCloseTo(mult));
  });

  it('reports progress toward the next star', () => {
    expect(B.masteryProgress(0)).toEqual({ stars: 1, have: 0, next: 10, ratio: 0 });
    expect(B.masteryProgress(20)).toEqual({ stars: 2, have: 20, next: 30, ratio: 0.5 });
    expect(B.masteryProgress(400)).toEqual({ stars: 5, have: 400, next: null, ratio: 1 });
  });
});

describe('streak, grades and values', () => {
  it('climbs the streak ladder', () => {
    const ladder = [0, 1, 2, 3, 4, 5, 6, 7, 8, 30].map(B.streakMult);
    expect(ladder).toEqual([1, 1.25, 1.5, 2, 3, 5, 5, 5, 8, 8]);
  });

  it('uses the grade and rarity multipliers', () => {
    expect(B.GRADE_MULT).toEqual({ MISS: 0.5, GOOD: 1, PERFECT: 3, JACKPOT: 5 });
    expect(B.RARITY_MULT).toEqual({ COMMON: 1, RARE: 2, EPIC: 5, MYTHIC: 10 });
    expect(B.GRADE_XP).toEqual({ MISS: 3, GOOD: 5, PERFECT: 8, JACKPOT: 12 });
  });

  it('combines every multiplier in a crack value', () => {
    const base = {
      tier: 1, hammerLevel: 1, grade: 'GOOD', rarity: 'COMMON', stars: 1, streak: 0, globalMult: 1,
    } as const;
    expect(B.crackValue(base)).toBe(10);
    expect(B.crackValue({ ...base, grade: 'PERFECT', streak: 5 })).toBe(150);
    expect(B.crackValue({ ...base, fever: true })).toBe(30);
    expect(B.crackValue({ ...base, mega: true })).toBe(40);
    expect(B.crackValue({ ...base, golden: true })).toBe(50);
    expect(B.crackValue({ ...base, boost: true })).toBe(20);
    expect(B.crackValue({ ...base, grade: 'MISS', globalMult: 0.001 })).toBe(1);
  });

  it('stacks shelf, prestige and hammer coin bonuses', () => {
    expect(B.globalCoinMult({ shelfCount: 0, totalShards: 0, hammer: 'standard' })).toBe(1);
    expect(B.globalCoinMult({ shelfCount: 2, totalShards: 2, hammer: 'magnet' })).toBeCloseTo(1.5 * 2 * 1.25);
    expect(B.hammerCoinMult('cosmic')).toBe(1.5);
  });
});

describe('timing zones', () => {
  const zones = (o: Partial<Parameters<typeof B.zonesFor>[0]> = {}) =>
    B.zonesFor({ hammerLevel: 1, hammer: 'standard', fever: false, missStreak: 0, ...o });

  it('starts at the base widths and nests jackpot inside perfect inside good', () => {
    const z = zones();
    expect(z.jackpotHalf).toBeCloseTo(0.022);
    expect(z.perfectHalf).toBeCloseTo(0.075);
    expect(z.goodHalf).toBeCloseTo(0.3);
    for (let L = 1; L <= 60; L++) {
      for (const fever of [false, true]) {
        const v = zones({ hammerLevel: L, fever, missStreak: 5, hammer: 'cosmic' });
        expect(v.jackpotHalf).toBeLessThan(v.perfectHalf);
        expect(v.perfectHalf).toBeLessThan(v.goodHalf);
        expect(v.perfectHalf).toBeLessThanOrEqual(B.PERFECT_CAP);
      }
    }
  });

  it('widens Perfect with level (capped), fever, Cosmic Breaker and miss assist', () => {
    expect(zones({ hammerLevel: 6 }).perfectHalf).toBeCloseTo(0.09);
    expect(zones({ hammerLevel: 500 }).perfectHalf).toBeCloseTo(0.15);
    expect(zones({ fever: true }).perfectHalf).toBeCloseTo(0.15);
    expect(zones({ hammer: 'cosmic' }).perfectHalf).toBeCloseTo(0.09);
    expect(zones({ missStreak: 2 }).perfectHalf).toBeCloseTo(0.075);
    expect(zones({ missStreak: 3 }).perfectHalf).toBeCloseTo(0.075 + B.MISS_ASSIST_BONUS);
  });

  it('widens the Jackpot core with level and the Prism Cutter', () => {
    expect(zones({ hammerLevel: 500 }).jackpotHalf).toBeCloseTo(0.036);
    expect(zones({ hammer: 'prism' }).jackpotHalf).toBeCloseTo(0.022 * 1.35);
  });

  it('grades the needle by its distance from the centre', () => {
    const z = zones();
    expect(B.gradeForNeedle(0.5, z)).toBe('JACKPOT');
    expect(B.gradeForNeedle(0.54, z)).toBe('PERFECT');
    expect(B.gradeForNeedle(0.46, z)).toBe('PERFECT');
    expect(B.gradeForNeedle(0.7, z)).toBe('GOOD');
    expect(B.gradeForNeedle(0.95, z)).toBe('MISS');
  });

  it('sweeps the needle as a triangle wave', () => {
    expect([0, 0.25, 0.5, 0.75, 1, 2.25].map(B.needleAt)).toEqual([0, 0.5, 1, 0.5, 0, 0.5]);
    expect(B.needleSpeed(8)).toBeGreaterThan(B.needleSpeed(1));
  });
});

describe('offline earnings', () => {
  const hour = 3_600_000;
  const earn = (chiselLevel: number, elapsedMs: number) =>
    B.offlineEarnings({ chiselLevel, elapsedMs, tier: 1, hammerLevel: 1, stars: 1, globalMult: 1 });

  it('caps the hours by chisel level, from 2 up to 8', () => {
    expect([0, 1, 2, 5, 13, 40].map(B.offlineCapHours)).toEqual([0, 2, 2.5, 4, 8, 8]);
  });

  it('pays nothing without a chisel, for short breaks or for a broken clock', () => {
    expect(earn(0, 5 * hour)).toBe(0);
    expect(earn(3, (B.OFFLINE_MIN_SECONDS - 1) * 1000)).toBe(0);
    expect(earn(3, -hour)).toBe(0);
    expect(earn(3, Number.NaN)).toBe(0);
  });

  it('grows with time away and stops at the cap', () => {
    expect(earn(1, hour)).toBe(B.niceCoins((3600 / 4) * 10 * B.OFFLINE_EFFICIENCY));
    expect(earn(1, 2 * hour)).toBeGreaterThan(earn(1, hour));
    expect(earn(1, 100 * hour)).toBe(earn(1, 2 * hour));
    expect(earn(13, 100 * hour)).toBe(earn(13, 8 * hour));
  });
});

describe('prestige shards', () => {
  it('is floor(sqrt(lifetime / PRESTIGE_DIVISOR)) minus the shards already owned', () => {
    expect(B.prestigeShards(0, 0)).toBe(0);
    const d = B.PRESTIGE_DIVISOR;
    expect(B.prestigeShards(d - 1, 0)).toBe(0);
    expect(B.prestigeShards(d, 0)).toBe(1);
    expect(B.prestigeShards(16 * d, 0)).toBe(4);
    expect(B.prestigeShards(16 * d, 3)).toBe(1);
    expect(B.prestigeShards(16 * d, 9)).toBe(0);
    expect(B.prestigeShards(-5, 0)).toBe(0);
  });

  it('gives +50% per shard and knows where the next one is', () => {
    expect(B.shardMult(3)).toBe(2.5);
    const d = B.PRESTIGE_DIVISOR;
    expect(B.nextShardAt(0, 0)).toBe(d);
    expect(B.nextShardAt(16 * d, 0)).toBe(25 * d);
    for (const [life, owned] of [[4 * d, 0], [36 * d, 2], [100, 4]] as const) {
      const at = B.nextShardAt(life, owned);
      expect(B.prestigeShards(at, owned)).toBe(B.prestigeShards(life, owned) + 1);
    }
  });
});

describe('catalog integrity', () => {
  it('has 8 tiers with rising price and value', () => {
    expect(TIERS).toHaveLength(8);
    expect(MAX_TIER).toBe(8);
    expect(TIERS.map((t) => t.tier)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(TIERS.map((t) => t.unlockCost)).toEqual([0, 15e3, 4e5, 5e6, 5e7, 4e8, 3e9, 2e10]);
    expect(TIERS.map((t) => t.baseValue)).toEqual([10, 30, 80, 200, 500, 1500, 4000, 10000]);
    expect(new Set(TIERS.map((t) => t.place)).size).toBe(8);
    expect(new Set(TIERS.map((t) => t.silhouette)).size).toBe(8);
  });

  it('has 48 unique crystals, six per tier in C C R R E M order', () => {
    expect(CRYSTALS).toHaveLength(48);
    expect(new Set(CRYSTALS.map((c) => c.id)).size).toBe(48);
    expect(new Set(CRYSTALS.map((c) => c.name)).size).toBe(48);
    for (const tier of TIERS) {
      const crystals = tier.crystalIds.map(getCrystal);
      expect(crystals.map((c) => c.id)).toEqual(tier.crystalIds);
      expect(crystals.map((c) => c.tier)).toEqual(Array(6).fill(tier.tier));
      expect(crystals.map((c) => c.slot)).toEqual([0, 1, 2, 3, 4, 5]);
      expect(crystals.map((c) => c.rarity)).toEqual(['COMMON', 'COMMON', 'RARE', 'RARE', 'EPIC', 'MYTHIC']);
    }
    for (const c of CRYSTALS) {
      expect(c.color).toMatch(/^#[0-9A-F]{6}$/i);
      expect(c.color2).toMatch(/^#[0-9A-F]{6}$/i);
    }
  });

  it('has the six special hammers with their gem prices', () => {
    expect(HAMMERS.map((h) => [h.id, h.gemCost])).toEqual([
      ['magnet', 250], ['guard', 600], ['fever', 1200], ['prism', 2000], ['lucky', 3000], ['cosmic', 5000],
    ]);
  });

  it('has six eras covering every artisan level without gaps', () => {
    expect(ERAS).toHaveLength(6);
    expect(ERAS[0]!.minLevel).toBe(1);
    ERAS.slice(1).forEach((era, i) => expect(era.minLevel).toBe(ERAS[i]!.maxLevel + 1));
    expect(ERAS[5]!.maxLevel).toBe(Infinity);
    expect([1, 3, 4, 8, 13, 19, 25, 99].map(B.eraForLevel)).toEqual([0, 0, 1, 2, 3, 4, 5, 5]);
  });

  it('clamps out-of-range tier lookups', () => {
    expect(getTier(0).tier).toBe(1);
    expect(getTier(99).tier).toBe(8);
  });

  it('evolves the standard hammer every five levels', () => {
    expect([1, 4, 5, 10, 15, 20, 80].map(B.hammerLookForLevel)).toEqual(
      ['wood', 'wood', 'iron', 'brass', 'gold', 'plasma', 'plasma'],
    );
    expect(B.hammerVisual(12, 'cosmic')).toBe('cosmic');
  });
});

describe('reward tables', () => {
  it('has a reward on every Level Road level and a gem gift past its end', () => {
    expect(levelRewards(1)).toEqual([]);
    for (let L = 2; L <= B.ROAD_MAX_LEVEL; L++) expect(levelRewards(L).length, `level ${L}`).toBeGreaterThan(0);
    expect(levelRewards(B.ROAD_MAX_LEVEL + 1)).toEqual([{ kind: 'gems', amount: 20 }]);
    const all = Array.from({ length: B.ROAD_MAX_LEVEL }, (_, i) => levelRewards(i + 1)).flat();
    expect(new Set(all.map((r) => r.kind)).size).toBe(10);
    // Every special hammer but the Fever Crusher, which is only sold in the shop.
    expect(all.filter((r) => r.kind === 'hammer').map((r) => r.hammer).sort()).toEqual(
      HAMMERS.map((h) => h.id).filter((id) => id !== 'fever').sort(),
    );
    for (const r of all) {
      expect(rewardLabel(r)).toBeTruthy();
      if (r.kind === 'workshop') expect(ERAS[r.era!]!.minLevel).toBeGreaterThan(1);
    }
  });

  it('never offers a tiny coin reward', () => {
    expect(B.rewardCoins(100, 1)).toBe(500);
    expect(B.rewardCoins(100, 8)).toBe(500_000);
    expect(B.rewardCoins(1_000_000, 1)).toBe(1_000_000);
  });

  it('hands out goals with round targets and a reward, the same for the same number', () => {
    expect([0, 1, 2].map((i) => goalFor(i, 1).type)).toEqual(['crack', 'perfect', 'upgrade']);
    for (let i = 0; i < 60; i++) {
      for (const tier of [1, 8]) {
        const goal = goalFor(i, tier);
        expect(goal).toEqual(goalFor(i, tier));
        expect(goal.target).toBeGreaterThan(0);
        expect(goal.rewards.length).toBeGreaterThan(0);
        expect(goal.title).toBeTruthy();
        if (goal.type === 'streak') expect(goal.target).toBeLessThanOrEqual(8);
      }
    }
  });

  it('fills a chest with coins, gems and a bonus, and a week of daily gifts', () => {
    for (const roll of [0, 0.5, 0.999]) {
      const chest = chestRewards(3, [roll, roll, roll]);
      expect(chest).toHaveLength(3);
      expect(chest[0]!.kind).toBe('coins');
      expect(chest[1]!.kind).toBe('gems');
      for (const r of chest) expect(r.amount).toBeGreaterThan(0);
    }
    for (let day = 1; day <= 7; day++) expect(dailyRewards(day, 2).length).toBeGreaterThan(0);
    expect(dailyRewards(8, 2)).toEqual(dailyRewards(1, 2));
  });
});

describe('number formatting', () => {
  it('stays short and never rounds up', () => {
    expect(formatNum(999)).toBe('999');
    expect(formatNum(9_999)).toBe('9,999');
    expect(formatNum(10_000)).toBe('10K');
    expect(formatNum(22_500)).toBe('22.5K');
    expect(formatNum(1_500_000)).toBe('1.5M');
    expect(formatNum(999_999)).toBe('999K');
    expect(formatNum(Number.NaN)).toBe('0');
    for (const n of [1, 12_345, 7_654_321, 9.99e11, 3.3e15, 1e18]) {
      expect(formatNum(n).length).toBeLessThanOrEqual(7);
    }
  });
});
