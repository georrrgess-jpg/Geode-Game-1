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
  it('prices a whole stretch of Power as the sum of its single levels', () => {
    let sum = 0;
    for (let l = 63; l < 70; l++) sum += B.hammerCost(l);
    expect(B.priceTo(70, 63)).toBe(sum);
    expect(B.priceTo(64, 63)).toBe(B.hammerCost(63));
    expect(B.priceTo(63, 63)).toBe(0);
    // levels carried over from an old save are not paid for again
    expect(B.priceTo(70, 63, 10)).toBe(B.priceTo(60, 53));
  });

  it('follows the hammer, luck and chisel formulas', () => {
    expect([1, 2, 3, 4, 5].map(B.hammerCost)).toEqual([60, 120, 250, 400, 700]);
    expect([1, 2, 3, 4].map(B.luckCost)).toEqual([600, 900, 1400, 2200]);
    expect([1, 2, 3, 4].map(B.chiselCost)).toEqual([1800, 3000, 5500, 10000]);
    expect(B.chiselUpgradeCost(0)).toBe(1800);
    expect(B.chiselUpgradeCost(1)).toBe(3000);
    expect(B.upgradeCost('hammer', 2)).toBe(B.hammerCost(2));
    expect(B.upgradeCost('luck', 2)).toBe(B.luckCost(2));
    expect(B.upgradeCost('chisel', 0)).toBe(1800);
  });

  it('only ever asks a round price', () => {
    const tag = (n: number): boolean => B.nice(n) === n;
    for (let L = 1; L <= 60; L++) {
      // past the first levels Power asks two-figure prices, for steps finer than the price-tag ladder
      for (const cost of [B.hammerCost(L), B.luckCost(L), B.chiselCost(L)]) {
        const step = 10 ** Math.max(0, Math.floor(Math.log10(cost)) - 1);
        expect(tag(cost) || cost % step === 0, `price ${cost}`).toBe(true);
      }
      expect(B.xpForLevel(L) % 10).toBe(0);
    }
    for (const t of TIERS) expect(tag(t.unlockCost) || t.unlockCost === 0).toBe(true);
    expect([1_782, 1_400, 47, 0, -5].map(B.nice)).toEqual([1_800, 1_400, 45, 0, 0]);
  });

  it('rounds coin awards to readable numbers', () => {
    expect([0, 0.2, 7.4, 19, 47, 99, 101, 1_782, 123_456].map(B.niceCoins)).toEqual(
      [0, 1, 7, 19, 47, 99, 101, 1_780, 123_000],
    );
  });

  it('marks every fifth level as a milestone and grows the buddy', () => {
    expect([0, 1, 5, 9, 10].map(B.isMilestone)).toEqual([false, false, true, false, true]);
    expect([0, 4, 5].map(B.nextMilestone)).toEqual([5, 5, 10]);
    expect([0, 4, 5, 10, 15, 20, 90].map(B.buddyForm)).toEqual([0, 0, 1, 2, 3, 4, 4]);
    expect([0, 1, 7, 8, 14, 15].map(B.buddyCount)).toEqual([0, 1, 1, 2, 2, 3]);
  });

  it('rises strictly with level', () => {
    for (let L = 1; L < 140; L++) {
      expect(B.hammerCost(L + 1)).toBeGreaterThan(B.hammerCost(L));
      expect(B.luckCost(L + 1)).toBeGreaterThan(B.luckCost(L));
      expect(B.chiselCost(L + 1)).toBeGreaterThan(B.chiselCost(L));
      if (L < B.ARTISAN_MAX) expect(B.xpForLevel(L + 1)).toBeGreaterThan(B.xpForLevel(L));
      else expect(B.xpForLevel(L + 1)).toBe(B.xpForLevel(B.ARTISAN_MAX)); // a Mastery Star costs the same every time
    }
  });

  it('scales hammer value and XP', () => {
    expect(B.hammerValueMult(1)).toBe(1);
    expect(B.hammerValueMult(6)).toBeCloseTo(2);
    expect(B.hammerValueMult(21)).toBeCloseTo(5 * B.POWER_SURGE_MULT ** 2);
    expect(B.xpForLevel(1)).toBe(100);
    expect(B.xpForLevel(2)).toBe(290);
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
    expect(B.rarePercent(1)).toBe(20);
    expect(B.rarePercent(10)).toBeGreaterThan(B.rarePercent(1));
    expect(B.rarePercent(1, 'lucky')).toBeGreaterThan(B.rarePercent(1));
  });
});

describe('mastery', () => {
  it('awards stars at 0, 25, 100, 300 and 800 cracks', () => {
    const at = [0, 24, 25, 99, 100, 299, 300, 799, 800, 10_000];
    expect(at.map(B.masteryStars)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  });

  it('multiplies value by 10% per extra star', () => {
    [1, 1.1, 1.2, 1.3, 1.4].forEach((mult, i) => expect(B.masteryMult(i + 1)).toBeCloseTo(mult));
  });

  it('reports progress toward the next star', () => {
    expect(B.masteryProgress(0)).toEqual({ stars: 1, have: 0, next: 25, ratio: 0 });
    expect(B.masteryProgress(200)).toEqual({ stars: 3, have: 200, next: 300, ratio: 0.5 });
    expect(B.masteryProgress(900)).toEqual({ stars: 5, have: 900, next: null, ratio: 1 });
  });
});

describe('streak, grades and values', () => {
  it('climbs the streak ladder', () => {
    const ladder = [0, 1, 2, 3, 4, 5, 9, 10, 15, 20, 30, 50, 80].map((n) => B.streakMult(n));
    expect(ladder).toEqual([1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.5, 1.7, 1.8, 1.9, 2.1, 2.6, 2.6]);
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
    expect(B.crackValue({ ...base, grade: 'PERFECT', streak: 5 })).toBe(45);
    expect(B.crackValue({ ...base, fever: true })).toBe(20);
    expect(B.crackValue({ ...base, mega: true })).toBe(10 * B.MEGA_BURST);
    expect(B.crackValue({ ...base, golden: true })).toBe(50);
    expect(B.crackValue({ ...base, boost: true })).toBe(20);
    expect(B.crackValue({ ...base, grade: 'MISS', globalMult: 0.001 })).toBe(1);
  });

  it('stacks shelf, prestige and hammer coin bonuses', () => {
    expect(B.globalCoinMult({ shelfCount: 0, totalShards: 0, hammer: 'standard' })).toBe(1);
    expect(B.globalCoinMult({ shelfCount: 2, totalShards: 2, hammer: 'magnet' })).toBeCloseTo(1.2 * 1.4 * 1.25);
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

describe('buddy chips', () => {
  it('chips faster every level, from 3s to 1.1s', () => {
    expect([0, 1, 2, 20, 50].map((L) => B.chiselInterval(L))).toEqual([0, 3, 2.9, 1.1, 1.1]);
  });

  it('holds three to six chips on a rock', () => {
    expect([0, 1, 4, 5, 10, 15, 20, 90].map(B.buddyChipMax)).toEqual([0, 3, 3, 4, 5, 6, 6, 6]);
  });

  it('adds one point of full-chip bonus a level, two once past level 8', () => {
    for (let L = 1; L <= 40; L++) {
      const full = B.buddyBonus(L, B.buddyChipMax(L));
      expect(full).toBeCloseTo(B.buddyFullBonus(L), 2);
      expect(full).toBeLessThanOrEqual(0.42);
      if (L > 1 && L <= B.CHISEL_MAX) expect(full - B.buddyFullBonus(L - 1)).toBeCloseTo(L <= 8 ? 0.01 : 0.02, 2);
    }
    expect(B.buddyFullBonus(1)).toBeCloseTo(0.11);
    expect([8, 12, 20].map(B.buddyFullBonus)).toEqual([0.18, 0.26, 0.42]);
    expect([B.buddyBonus(0, 3), B.buddyBonus(5, 0), B.buddyBonus(5, 99)]).toEqual([0, 0, 0.15]);
  });
});

describe('Power and Fortune', () => {
  it('give a visible gain at every level, with a jump every tenth Power level', () => {
    for (let L = 1; L < 80; L++) {
      expect(B.niceCoins(10 * B.hammerValueMult(L + 1))).toBeGreaterThan(B.niceCoins(10 * B.hammerValueMult(L)));
    }
    expect(B.hammerValueMult(10) / B.hammerValueMult(9)).toBeCloseTo((2.8 / 2.6) * B.POWER_SURGE_MULT);
  });

  it('adds one point of rare chance per Fortune level up to its cap', () => {
    for (let L = 1; L <= B.LUCK_MAX; L++) expect(B.rarePercent(L)).toBe(20 + L - 1);
    expect(B.rarityOdds(B.LUCK_MAX + 40)).toEqual(B.rarityOdds(B.LUCK_MAX));
    expect(B.upgradeCap('luck')).toBe(B.LUCK_MAX);
    expect(B.rarityOdds(1).MYTHIC).toBeCloseTo(0.004);
    expect(B.rarityOdds(B.LUCK_MAX).MYTHIC).toBeCloseTo(0.01);
  });

  it('offers a re-cut for Epic and Mythic only', () => {
    expect(RARITIES.filter(B.offersRecut)).toEqual(['EPIC', 'MYTHIC']);
  });
});

describe('prestige shards', () => {
  it('is the fourth root of lifetime / PRESTIGE_DIVISOR, minus the shards already owned', () => {
    expect(B.prestigeShards(0, 0)).toBe(0);
    const d = B.PRESTIGE_DIVISOR;
    expect(B.prestigeShards(d - 1, 0)).toBe(0);
    expect(B.prestigeShards(d, 0)).toBe(1);
    expect(B.prestigeShards(256 * d, 0)).toBe(4);
    expect(B.prestigeShards(256 * d, 3)).toBe(1);
    expect(B.prestigeShards(256 * d, 9)).toBe(0);
    expect(B.prestigeShards(-5, 0)).toBe(0);
  });

  it('gives +20% per shard and knows where the next one is', () => {
    expect(B.shardMult(3)).toBeCloseTo(1.6);
    const d = B.PRESTIGE_DIVISOR;
    expect(B.nextShardAt(0, 0)).toBe(d);
    expect(B.nextShardAt(256 * d, 0)).toBe(625 * d);
    for (const [life, owned] of [[16 * d, 0], [1296 * d, 2], [100, 4]] as const) {
      const at = B.nextShardAt(life, owned);
      expect(B.prestigeShards(at, owned)).toBe(B.prestigeShards(life, owned) + 1);
    }
  });
});

describe('catalog integrity', () => {
  it('has places with rising price and value, the first eight as they always were', () => {
    expect(MAX_TIER).toBe(TIERS.length);
    expect(TIERS.map((t) => t.tier)).toEqual(TIERS.map((_, i) => i + 1));
    expect(TIERS.map((t) => t.unlockCost)).toEqual([0, 6e4, 8e5, 1.6e7, 1.6e8, 1.2e9, 2e10, 6e11, 2.5e12]);
    expect(TIERS.map((t) => t.baseValue)).toEqual([10, 30, 80, 200, 500, 1500, 4000, 10000, 20000]);
    expect(new Set(TIERS.map((t) => t.place)).size).toBe(MAX_TIER);
    expect(new Set(TIERS.map((t) => t.silhouette)).size).toBe(MAX_TIER);
  });

  it('has unique crystals, six per tier in C C R R E M order', () => {
    expect(CRYSTALS).toHaveLength(MAX_TIER * 6);
    expect(new Set(CRYSTALS.map((c) => c.id)).size).toBe(CRYSTALS.length);
    expect(new Set(CRYSTALS.map((c) => c.name)).size).toBe(CRYSTALS.length);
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
      ['magnet', 250], ['guard', 600], ['fever', 1200], ['prism', 2000], ['lucky', 3000], ['cosmic', 5500],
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
    expect(getTier(99).tier).toBe(MAX_TIER);
  });

  it('evolves the standard hammer every ten levels', () => {
    expect([1, 9, 10, 20, 30, 40, 80].map(B.hammerLookForLevel)).toEqual(
      ['wood', 'wood', 'iron', 'brass', 'gold', 'plasma', 'plasma'],
    );
    expect(B.hammerVisual(12, 'cosmic')).toBe('cosmic');
  });
});

describe('reward tables', () => {
  it('has a reward on every Level Road level and ends at level 60', () => {
    expect(levelRewards(1)).toEqual([]);
    for (let L = 2; L <= B.ROAD_MAX_LEVEL; L++) expect(levelRewards(L).length, `level ${L}`).toBeGreaterThan(0);
    expect(B.ROAD_MAX_LEVEL).toBe(60);
    expect(levelRewards(B.ROAD_MAX_LEVEL + 1)).toEqual([]);
    const all = Array.from({ length: B.ROAD_MAX_LEVEL }, (_, i) => levelRewards(i + 1)).flat();
    expect(new Set(all.map((r) => r.kind)).size).toBe(11); // vault keys on the even levels too
    for (let L = 1; L <= 61; L++) expect(levelRewards(L).filter((r) => r.kind === 'keys'), `keys of ${L}`).toHaveLength(L % 2 === 0 && L <= 60 ? 1 : 0);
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
    expect(B.rewardCoins(100, 1)).toBe(300);
    expect(B.rewardCoins(100, 8)).toBe(300_000);
    expect(B.rewardCoins(1_000_000, 1)).toBe(1_000_000);
  });

  it('keeps every coin reward worth a sensible number of cracks at every stage, as a round number', () => {
    // a new player, the critic's mid game and the late game
    for (const worth of [10, 4_820, 18_400_000]) {
      const coinsOf = (list: Array<{ kind: string; amount: number }>): number[] =>
        list.filter((r) => r.kind === 'coins').map((r) => r.amount);
      const paid = [
        ...Array.from({ length: B.ROAD_MAX_LEVEL }, (_, i) => coinsOf(levelRewards(i + 1, worth))).flat(),
        ...Array.from({ length: 60 }, (_, i) => coinsOf(goalFor(i, 3, worth, worth).rewards)).flat(),
        ...[0, 0.5, 0.999].flatMap((x) => coinsOf(chestRewards(3, [x, x, x], worth))),
        ...Array.from({ length: 7 }, (_, i) => coinsOf(dailyRewards(i + 1, 3, worth))).flat(),
      ];
      expect(paid.length).toBe(24); // 10 on the road, 10 goals, 3 chests, 1 daily gift
      for (const coins of paid) {
        expect(coins / worth).toBeGreaterThanOrEqual(B.REWARD_FLOOR * 0.9); // rounding to a price tag
        expect(coins / worth).toBeLessThanOrEqual(275);
        expect(B.nice(coins), `clean number ${coins}`).toBe(coins);
      }
    }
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
        if (goal.type === 'streak') expect(goal.target).toBeLessThanOrEqual(15);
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

describe('the way to the next place', () => {
  it('only goes forward while you earn, whatever you buy, and is full only when the purse has the price', () => {
    for (let tier = 1; tier < MAX_TIER; tier++) {
      const cost = getTier(tier + 1).unlockCost;
      const last = getTier(tier).unlockCost;
      let before = 0;
      for (let k = 0; k <= 40; k++) {
        const all = last * 1.5 + (cost * 2 - last * 1.5) * (k / 40);
        const way = B.placeWay(0, all, cost, last);
        expect(way).toBeGreaterThanOrEqual(before);
        expect(way).toBeLessThanOrEqual(0.95);
        before = way;
      }
      expect(B.placeWay(cost - 1, cost * 2, cost, last)).toBeLessThan(1);
      expect(B.placeWay(cost, cost, cost, last)).toBe(1);
    }
  });

  it('counts the purse after starting over, when the lifetime says nothing', () => {
    expect(B.placeWay(0, 1e12, 60_000, 0)).toBe(0);
    expect(B.placeWay(30_000, 1e12, 60_000, 0)).toBe(0.5);
  });
});
