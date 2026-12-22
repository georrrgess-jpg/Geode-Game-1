/**
 * Every economy and feel number in the game (v3: paced for about ten hours, see docs/DESIGN_V3.md).
 * Modules import from here; no magic numbers elsewhere. tests/pacing.test.ts guards the pacing.
 */
import { ERAS, getTier, MAX_TIER } from '../data/catalog';
import type { EquippedHammer, HammerVisual, HitGrade, Rarity, UpgradeKind, Zones } from '../shared/types';

// ---------- Rounding ----------
const LADDER = [1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.8, 2, 2.2, 2.5, 2.8, 3, 3.5, 4, 4.5, 5, 5.5, 6, 7, 8, 9];

/** The closest "price tag" number: 50, 120, 150, 2,500, 40,000 ... */
export function nice(n: number): number {
  if (!(n > 0)) return 0;
  if (n < 10) return Math.round(n);
  const mag = 10 ** Math.floor(Math.log10(n));
  let best = 10 * mag;
  for (const m of LADDER) if (Math.abs(Math.log(n / (m * mag))) < Math.abs(Math.log(n / best))) best = m * mag;
  return Math.round(best);
}

/** The next price tag strictly above n. */
export function niceAbove(n: number): number {
  if (n < 10) return Math.floor(n) + 1;
  const mag = 10 ** Math.floor(Math.log10(n));
  for (const m of LADDER) if (Math.round(m * mag) > n) return Math.round(m * mag);
  return Math.round(10 * mag);
}

/** Round a coin award: whole under 1,000, then three significant figures, so every level shows a gain. */
export function niceCoins(v: number): number {
  if (!(v > 0)) return 0;
  if (v < 1000) return Math.max(1, Math.round(v));
  const mag = 10 ** (Math.floor(Math.log10(v)) - 2);
  return Math.round(v / mag) * mag;
}

/** Two significant figures (the finer price tags of the late game, where the ladder's steps are too wide), above `prev`. */
function twoFigures(n: number, prev: number): number {
  const step = (v: number): number => 10 ** (Math.floor(Math.log10(v)) - 1);
  return Math.max(Math.round(n / step(n)) * step(n), prev + step(prev));
}

/** A strictly increasing series of price tags; past `knee` steps it climbs by `late` instead. */
function priceSeries(first: number, growth: number, knee = 999, late = growth): (step: number) => number {
  const cache: number[] = [nice(first)];
  return (step) => {
    const n = Math.max(1, Math.min(999, Math.floor(step)));
    while (cache.length < n) {
      const prev = cache[cache.length - 1]!;
      const raw = first * Math.pow(growth, Math.min(cache.length, knee - 1)) * Math.pow(late, Math.max(0, cache.length - knee + 1));
      cache.push(
        cache.length < knee ? Math.max(nice(raw), niceAbove(prev)) : twoFigures(raw, prev),
      );
    }
    return cache[n - 1]!;
  };
}

// ---------- Timing / pacing ----------
export const MAX_DT = 0.05;
export const SWING_TIME = 0.12; // tap -> impact (s)
export const SPLIT_TIME = 1.55; // final impact -> next geode
export const FEVER_SPLIT_TIME = 0.5;
export const HIT_RECOVER_TIME = 0.2; // between Mega-Geode hits
export const SPAWN_TIME = 0.4; // drop-in; taps accepted from half of this
export const MEGA_EVERY = 10;
export const MEGA_HITS = 3;
export const MEGA_BURST = 4;
export const MEGA_SPEEDUP = 1.1; // needle speed factor per hit already landed
export const FEVER_EVERY = 20;
export const FEVER_EVERY_CRUSHER = 15;
export const FEVER_DURATION = 7;
export const FEVER_PAYOUT = 2;
export const FEVER_NEEDLE_SPEED = 0.8;
export const FEVER_ZONE_MULT = 2;
export const AUTOSAVE_SECONDS = 5;
export const GUARD_COOLDOWN = 20;
export const TUTORIAL_NEEDLE_SPEED = 0.8;
export const TUTORIAL_DONE = 99;
export const TUTORIAL_RARE_ROCK = 4;

/** Full left-right-left needle cycles per second. About 1.4s end to end at tier 1. */
export const needleSpeed = (tier: number): number => 0.36 + 0.012 * (Math.min(MAX_TIER, tier) - 1);

// ---------- Re-cut ----------
export const RECUT_WIN_MULT = 2.5;
export const RECUT_FAIL_MULT = 0.5;
export const RECUT_OFFER_SECONDS = 7;
export const RECUT_DIAL_SPEED = 3.0; // rad/s
export const RECUT_WINDOW = 1.1; // rad
export const RECUT_TIMEOUT = 8; // dial ignored this long -> sells at face value
export const RECUT_RESULT_TIME = 1.0;

// ---------- Upgrades ----------
/** The first buys are cheap (the tutorial needs one), then 23% a level up to Power 60 and 7.5% after. */
const EARLY_POWER = [60, 120, 250, 400];
const powerPrice = priceSeries(300, 1.23, 60, 1.075);
export const hammerCost = (level: number): number => EARLY_POWER[Math.max(1, Math.floor(level)) - 1] ?? powerPrice(level);
/** Each Power level adds this share of the place's base value. */
export const POWER_STEP = 0.2;
/** Every tenth Power level also multiplies the pay by this: a jump you can feel. The first four bring a new hammer. */
export const POWER_SURGE_MULT = 1.25;
export const HAMMER_LOOK_EVERY = 10;
export const POWER_SURGE_EVERY = HAMMER_LOOK_EVERY;
export const HAMMER_LOOK_LEVELS: Array<{ visual: HammerVisual; level: number; name: string }> = [
  { visual: 'wood', level: 1, name: 'Wood Mallet' },
  { visual: 'iron', level: HAMMER_LOOK_EVERY, name: 'Iron Pick' },
  { visual: 'brass', level: HAMMER_LOOK_EVERY * 2, name: 'Brass Artisan' },
  { visual: 'gold', level: HAMMER_LOOK_EVERY * 3, name: 'Golden Sledge' },
  { visual: 'plasma', level: HAMMER_LOOK_EVERY * 4, name: 'Prism Plasma' },
];
export const hammerEvolutions = (L: number): number =>
  Math.max(0, Math.min(HAMMER_LOOK_LEVELS.length - 1, Math.floor(L / HAMMER_LOOK_EVERY)));
export const hammerValueMult = (L: number): number =>
  (1 + POWER_STEP * (L - 1)) * POWER_SURGE_MULT ** Math.floor(Math.max(0, L) / POWER_SURGE_EVERY);

export const luckCost = priceSeries(600, 1.55);
export const chiselCost = priceSeries(1_500, 1.8);
/** Price of the upgrade from the current level (level 0 buys the unlock). */
export const chiselUpgradeCost = (current: number): number => chiselCost(current + 1);

// ---------- Buddies: they chip the waiting rock, only the player's hit opens it ----------
/** Past this level a buddy would gain nothing, so no more are sold. */
export const CHISEL_MAX = 20;
/** Seconds between chips: 3.0s at level 1, a tenth faster every level. */
export const chiselInterval = (L: number): number =>
  L <= 0 ? 0 : (31 - Math.min(CHISEL_MAX, L)) / 10;
/** Most chips one rock can hold: 3, then one more at levels 5, 10 and 15. */
export const buddyChipMax = (L: number): number => (L <= 0 ? 0 : Math.min(6, 3 + Math.floor(L / 5)));
/** Extra payout of a fully chipped rock: +11% at level 1, one point per level, +30% at level 20. */
export const buddyFullBonus = (L: number): number => (L <= 0 ? 0 : (10 + Math.min(CHISEL_MAX, L)) / 100);
/** Extra payout for this many chips, 0.2 = +20%. */
export const buddyBonus = (L: number, chips: number): number => {
  const max = buddyChipMax(L);
  return max ? Math.round((buddyFullBonus(L) * Math.min(max, Math.max(0, chips)) * 1000) / max) / 1000 : 0;
};

export const MILESTONE_EVERY = 5;
export const MILESTONE_GEMS = 5;
export const isMilestone = (level: number): boolean => level > 0 && level % MILESTONE_EVERY === 0;
export const nextMilestone = (level: number): number => (Math.floor(level / MILESTONE_EVERY) + 1) * MILESTONE_EVERY;
export const upgradeCost = (kind: UpgradeKind, level: number): number =>
  kind === 'hammer' ? hammerCost(level) : kind === 'luck' ? luckCost(level) : chiselUpgradeCost(level);
/** Highest level that can be bought (Infinity for Power). */
export const upgradeCap = (kind: UpgradeKind): number =>
  kind === 'chisel' ? CHISEL_MAX : kind === 'luck' ? LUCK_MAX : Infinity;

/** Which buddy art (0..4) a buddy level shows, and how many buddies are on the bench. */
export const buddyForm = (L: number): number => Math.max(0, Math.min(4, Math.floor(L / MILESTONE_EVERY)));
export const buddyCount = (L: number): number => (L <= 0 ? 0 : L >= 15 ? 3 : L >= 8 ? 2 : 1);

// ---------- Timing zones ----------
export const GOOD_HALF = 0.3;
export const MISS_ASSIST_AFTER = 3;
export const MISS_ASSIST_BONUS = 0.025;
export const PERFECT_CAP = 0.24;

export function perfectHalf(L: number, opts: { fever?: boolean; hammer?: EquippedHammer; missStreak?: number } = {}): number {
  let half = Math.min(0.15, 0.075 + 0.003 * (L - 1));
  if (opts.hammer === 'cosmic') half *= 1.2;
  if ((opts.missStreak ?? 0) >= MISS_ASSIST_AFTER) half += MISS_ASSIST_BONUS;
  if (opts.fever) half *= FEVER_ZONE_MULT;
  return Math.min(PERFECT_CAP, half);
}

export function jackpotHalf(L: number, hammer: EquippedHammer = 'standard'): number {
  const half = Math.min(0.036, 0.022 + 0.0007 * (L - 1));
  return hammer === 'prism' ? half * 1.35 : half;
}

export function zonesFor(opts: { hammerLevel: number; hammer: EquippedHammer; fever: boolean; missStreak: number }): Zones {
  const perfect = perfectHalf(opts.hammerLevel, opts);
  return {
    jackpotHalf: jackpotHalf(opts.hammerLevel, opts.hammer),
    perfectHalf: perfect,
    goodHalf: Math.max(GOOD_HALF, perfect + 0.08),
  };
}

export function gradeForNeedle(needle: number, z: Zones): HitGrade {
  const d = Math.abs(needle - 0.5);
  if (d <= z.jackpotHalf) return 'JACKPOT';
  if (d <= z.perfectHalf) return 'PERFECT';
  if (d <= z.goodHalf) return 'GOOD';
  return 'MISS';
}

/** Triangle wave 0..1 for a phase measured in cycles. */
export function needleAt(phase: number): number {
  const p = phase - Math.floor(phase);
  return p < 0.5 ? p * 2 : 2 - p * 2;
}

// ---------- Multipliers ----------
export const GRADE_MULT: Record<HitGrade, number> = { MISS: 0.5, GOOD: 1, PERFECT: 3, JACKPOT: 5 };
export const RARITY_MULT: Record<Rarity, number> = { COMMON: 1, RARE: 2, EPIC: 5, MYTHIC: 10 };
export const GRADE_XP: Record<HitGrade, number> = { MISS: 3, GOOD: 5, PERFECT: 8, JACKPOT: 12 };
export const GOLDEN_CHANCE = 0.0125; // about one rock in eighty
export const GOLDEN_MULT = 5;
export const GOLDEN_AFTER_ROCKS = 8;
export const BOOST_MULT = 2;

export function streakMult(streak: number): number {
  if (streak >= 8) return 2;
  return [1, 1.1, 1.2, 1.3, 1.5, 1.5, 1.5, 1.5][Math.max(0, streak)]!;
}

export const MASTERY_THRESHOLDS = [0, 25, 100, 300, 800];
export const MASTERY_STEP = 0.1;
export function masteryStars(cracks: number): number {
  let s = 0;
  for (const t of MASTERY_THRESHOLDS) if (cracks >= t) s++;
  return Math.max(1, s);
}
export const masteryMult = (stars: number): number => 1 + MASTERY_STEP * (stars - 1);
/** Progress toward the next star. next is null at 5 stars. */
export function masteryProgress(cracks: number): { stars: number; have: number; next: number | null; ratio: number } {
  const stars = masteryStars(cracks);
  if (stars >= 5) return { stars, have: cracks, next: null, ratio: 1 };
  const from = MASTERY_THRESHOLDS[stars - 1]!;
  const next = MASTERY_THRESHOLDS[stars]!;
  return { stars, have: cracks, next, ratio: Math.min(1, (cracks - from) / (next - from)) };
}

// ---------- Rarity ----------
/** Chance of a rare-or-better geode: 20% at Fortune 1, one point per level, 50% at LUCK_MAX. */
export const RARE_BASE_PERCENT = 20;
export const LUCK_MAX = 31;
export const LUCKY_ODDS_BONUS = 1.2;
/** How the non-common chance is split. Mythic: 1 rock in 250 at the start, 1 in 100 at full Fortune. */
const RARE_SHARE: Record<Exclude<Rarity, 'COMMON'>, number> = { RARE: 0.8, EPIC: 0.18, MYTHIC: 0.02 };

/** Probability of each rarity, summing to 1. */
export function rarityOdds(luckLevel: number, hammer: EquippedHammer = 'standard'): Record<Rarity, number> {
  const percent = RARE_BASE_PERCENT + Math.max(0, Math.min(LUCK_MAX, luckLevel) - 1);
  const rare = (percent / 100) * (hammer === 'lucky' ? LUCKY_ODDS_BONUS : 1);
  return {
    COMMON: 1 - rare,
    RARE: rare * RARE_SHARE.RARE,
    EPIC: rare * RARE_SHARE.EPIC,
    MYTHIC: rare * RARE_SHARE.MYTHIC,
  };
}

/** Chance of a non-common geode, as the whole percentage shown on the Fortune card. */
export const rarePercent = (luckLevel: number, hammer: EquippedHammer = 'standard'): number =>
  Math.round((1 - rarityOdds(luckLevel, hammer).COMMON) * 100);

/** Only these are worth stopping the game for a re-cut offer. */
export const offersRecut = (rarity: Rarity): boolean => rarity === 'EPIC' || rarity === 'MYTHIC';

export function rollRarity(rand: number, odds: Record<Rarity, number>): Rarity {
  if (rand < odds.MYTHIC) return 'MYTHIC';
  if (rand < odds.MYTHIC + odds.EPIC) return 'EPIC';
  if (rand < odds.MYTHIC + odds.EPIC + odds.RARE) return 'RARE';
  return 'COMMON';
}

/** Crystal slot (0..5) inside a tier for a rarity. */
export function rollSlot(rarity: Rarity, rand: number): number {
  if (rarity === 'COMMON') return rand < 0.5 ? 0 : 1;
  if (rarity === 'RARE') return rand < 0.5 ? 2 : 3;
  return rarity === 'EPIC' ? 4 : 5;
}

// ---------- Artisan ----------
/** XP to go from `level` to the next: 100, 270, 440 ... a straight line, so late levels stay reachable. */
export const xpForLevel = (level: number): number => 100 + 170 * (Math.max(1, Math.floor(level)) - 1);
export const ROAD_MAX_LEVEL = 40;
/**
 * Coin rewards are counted in cracks (src/data/rewards.ts) and priced at what a crack is worth now,
 * so none is ever tiny. REWARD_FLOOR is the fewest cracks any of them is worth, before rounding.
 */
export const REWARD_FLOOR = 30;
export const rewardCoins = (amount: number, tier: number): number =>
  niceCoins(Math.max(amount, getTier(tier).baseValue * REWARD_FLOOR));

export function eraForLevel(level: number): number {
  for (let i = ERAS.length - 1; i >= 0; i--) if (level >= ERAS[i]!.minLevel) return i;
  return 0;
}

/** Standard-hammer look by hammer level: 5 tiers. */
export const hammerLookForLevel = (L: number): HammerVisual => HAMMER_LOOK_LEVELS[hammerEvolutions(L)]!.visual;
export const hammerVisual = (L: number, equipped: EquippedHammer): HammerVisual =>
  equipped === 'standard' ? hammerLookForLevel(L) : equipped;

// ---------- Global multipliers & values ----------
export const SHELF_BONUS = 0.1;
export const shelfMult = (claimed: number): number => 1 + SHELF_BONUS * claimed;
export const SHARD_BONUS = 0.2;
export const shardMult = (totalShards: number): number => 1 + SHARD_BONUS * totalShards;
export const hammerCoinMult = (h: EquippedHammer): number => (h === 'magnet' ? 1.25 : h === 'cosmic' ? 1.5 : 1);

export function globalCoinMult(o: { shelfCount: number; totalShards: number; hammer: EquippedHammer }): number {
  return shelfMult(o.shelfCount) * shardMult(o.totalShards) * hammerCoinMult(o.hammer);
}

export function crackValue(o: {
  tier: number; hammerLevel: number; grade: HitGrade; rarity: Rarity; stars: number;
  streak: number; globalMult: number; fever?: boolean; mega?: boolean; golden?: boolean; boost?: boolean;
  /** Overrides GRADE_MULT[grade], used for the Mega-Geode average. */
  gradeMult?: number;
}): number {
  const v =
    getTier(o.tier).baseValue *
    hammerValueMult(o.hammerLevel) *
    (o.gradeMult ?? GRADE_MULT[o.grade]) *
    RARITY_MULT[o.rarity] *
    masteryMult(o.stars) *
    streakMult(o.streak) *
    o.globalMult *
    (o.fever ? FEVER_PAYOUT : 1) *
    (o.mega ? MEGA_BURST : 1) *
    (o.golden ? GOLDEN_MULT : 1) *
    (o.boost ? BOOST_MULT : 1);
  return Math.max(1, niceCoins(v));
}

/** What a plain Good crack of a common geode pays with these upgrades: the "coins per crack" on screen. */
export const crackWorth = (o: { tier: number; hammerLevel: number; stars: number; globalMult: number }): number =>
  crackValue({ ...o, grade: 'GOOD', rarity: 'COMMON', streak: 0 });

/** A coin reward of this many cracks, as a clean price-tag number. */
export const crackReward = (cracks: number, worth: number): number => nice(cracks * worth);

// ---------- Prestige ----------
export const PRESTIGE_TIER = 6;
export const PRESTIGE_DIVISOR = 12_000_000;
/** A fourth root: lifetime coins grow a hundredfold after T6, the shard count only about threefold. */
export const prestigeShards = (lifetimeCoins: number, totalShards: number): number =>
  Math.max(0, Math.floor(Math.sqrt(Math.sqrt(Math.max(0, lifetimeCoins) / PRESTIGE_DIVISOR)) + 1e-9) - totalShards);
/** Lifetime coins at which the projected shard count goes up by one more. */
export const nextShardAt = (lifetimeCoins: number, totalShards: number): number => {
  const k = totalShards + prestigeShards(lifetimeCoins, totalShards) + 1;
  return k * k * k * k * PRESTIGE_DIVISOR;
};

// ---------- Gems, chests, goals ----------
export const JACKPOT_GEMS = 1;
export const PRISM_BONUS_GEMS = 1;
export const MEGA_GEMS = 2;
export const DISCOVERY_GEMS: Record<Rarity, number> = { COMMON: 1, RARE: 3, EPIC: 5, MYTHIC: 10 };
export const SHELF_GEMS = 30;
export const CAT_GEMS = 1;
export const CAT_COOLDOWN = 300; // seconds
export const CHEST_EVERY = 60;
export const GOAL_SLOTS = 3;
