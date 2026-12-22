/**
 * Every economy and feel number in the game (v2: rounded, readable numbers).
 * Owned by the lead orchestrator. Modules import from here; no magic numbers elsewhere.
 */
import { ERAS, getTier, MAX_TIER } from '../data/catalog';
import type { EquippedHammer, HammerVisual, HitGrade, Rarity, UpgradeKind, Zones } from '../shared/types';

// ---------- Rounding ----------
const LADDER = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8];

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

/** Round a coin award: whole under 20, steps of 5 under 100, then two significant figures. */
export function niceCoins(v: number): number {
  if (!(v > 0)) return 0;
  if (v < 20) return Math.max(1, Math.round(v));
  if (v < 100) return Math.round(v / 5) * 5;
  const mag = 10 ** (Math.floor(Math.log10(v)) - 1);
  return Math.round(v / mag) * mag;
}

/** A strictly increasing series of price tags. */
function priceSeries(first: number, growth: number): (step: number) => number {
  const cache: number[] = [nice(first)];
  return (step) => {
    const n = Math.max(1, Math.min(999, Math.floor(step)));
    while (cache.length < n) {
      const prev = cache[cache.length - 1]!;
      const raw = first * Math.pow(growth, cache.length);
      cache.push(Math.max(nice(raw), niceAbove(prev)));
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
export const MEGA_EVERY = 8;
export const MEGA_HITS = 3;
export const MEGA_BURST = 4;
export const MEGA_SPEEDUP = 1.1; // needle speed factor per hit already landed
export const FEVER_EVERY = 10;
export const FEVER_EVERY_CRUSHER = 7;
export const FEVER_DURATION = 7;
export const FEVER_PAYOUT = 3;
export const FEVER_NEEDLE_SPEED = 0.8;
export const FEVER_ZONE_MULT = 2;
export const AUTOSAVE_SECONDS = 5;
export const CHISEL_PLAYER_GRACE = 1.6; // auto-chisel waits this long after a player tap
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
export const RECUT_OFFER_ARM = 0.6; // taps this soon after an offer appears are ignored
export const RECUT_DIAL_SPEED = 3.0; // rad/s
export const RECUT_WINDOW = 1.1; // rad
export const RECUT_TIMEOUT = 8; // dial ignored this long -> sells at face value
export const RECUT_RESULT_TIME = 1.0;

// ---------- Upgrades ----------
export const hammerCost = priceSeries(50, 1.32);
export const hammerValueMult = (L: number): number => 1 + 0.25 * (L - 1);
export const luckCost = priceSeries(100, 1.45);
export const chiselCost = priceSeries(200, 1.55);
/** Price of the upgrade from the current level (level 0 buys the unlock). */
export const chiselUpgradeCost = (current: number): number => chiselCost(current + 1);
/** Past this level a buddy would gain nothing, so no more are sold. */
export const CHISEL_MAX = 20;
/** Seconds between buddy strikes: every level up to CHISEL_MAX is faster. */
const CHISEL_SECONDS = [4, 3.7, 3.4, 3.2, 3, 2.8, 2.6, 2.4, 2.2, 2, 1.9, 1.8, 1.7, 1.6, 1.5, 1.4, 1.3, 1.2, 1.1, 1];
export const chiselInterval = (L: number): number => (L <= 0 ? 0 : CHISEL_SECONDS[Math.min(CHISEL_MAX, L) - 1]!);
export const offlineCapHours = (L: number): number => (L <= 0 ? 0 : Math.min(8, 2 + 0.5 * (L - 1)));
export const OFFLINE_EFFICIENCY = 0.5;
export const OFFLINE_MIN_CLAIM = 10;
export const OFFLINE_MIN_SECONDS = 30;

export const MILESTONE_EVERY = 5;
export const MILESTONE_GEMS = 5;
export const isMilestone = (level: number): boolean => level > 0 && level % MILESTONE_EVERY === 0;
export const nextMilestone = (level: number): number => (Math.floor(level / MILESTONE_EVERY) + 1) * MILESTONE_EVERY;
export const upgradeCost = (kind: UpgradeKind, level: number): number =>
  kind === 'hammer' ? hammerCost(level) : kind === 'luck' ? luckCost(level) : chiselUpgradeCost(level);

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
export const GOLDEN_CHANCE = 0.04;
export const GOLDEN_MULT = 5;
export const GOLDEN_AFTER_ROCKS = 8;
export const BOOST_MULT = 2;

export function streakMult(streak: number): number {
  if (streak >= 8) return 8;
  return [1, 1.25, 1.5, 2, 3, 5, 5, 5][Math.max(0, streak)]!;
}

export const MASTERY_THRESHOLDS = [0, 10, 30, 75, 150];
export function masteryStars(cracks: number): number {
  let s = 0;
  for (const t of MASTERY_THRESHOLDS) if (cracks >= t) s++;
  return Math.max(1, s);
}
export const masteryMult = (stars: number): number => 1 + 0.15 * (stars - 1);
/** Progress toward the next star. next is null at 5 stars. */
export function masteryProgress(cracks: number): { stars: number; have: number; next: number | null; ratio: number } {
  const stars = masteryStars(cracks);
  if (stars >= 5) return { stars, have: cracks, next: null, ratio: 1 };
  const from = MASTERY_THRESHOLDS[stars - 1]!;
  const next = MASTERY_THRESHOLDS[stars]!;
  return { stars, have: cracks, next, ratio: Math.min(1, (cracks - from) / (next - from)) };
}

// ---------- Rarity ----------
const BASE_WEIGHTS: Record<Rarity, number> = { COMMON: 76, RARE: 18, EPIC: 5, MYTHIC: 1 };
export const LUCK_STEP = 0.08; // each luck level adds 8% to non-common weights
export const LUCKY_ODDS_BONUS = 1.2;

export function rarityWeights(luckLevel: number, hammer: EquippedHammer = 'standard'): Record<Rarity, number> {
  let m = 1 + LUCK_STEP * (luckLevel - 1);
  if (hammer === 'lucky') m *= LUCKY_ODDS_BONUS;
  return {
    COMMON: BASE_WEIGHTS.COMMON,
    RARE: BASE_WEIGHTS.RARE * m,
    EPIC: BASE_WEIGHTS.EPIC * m,
    MYTHIC: BASE_WEIGHTS.MYTHIC * m,
  };
}

/** Probability of each rarity, summing to 1. */
export function rarityOdds(luckLevel: number, hammer: EquippedHammer = 'standard'): Record<Rarity, number> {
  const w = rarityWeights(luckLevel, hammer);
  const total = w.COMMON + w.RARE + w.EPIC + w.MYTHIC;
  return { COMMON: w.COMMON / total, RARE: w.RARE / total, EPIC: w.EPIC / total, MYTHIC: w.MYTHIC / total };
}

/** Chance of a non-common geode, as the whole percentage shown on the Fortune card. */
export const rarePercent = (luckLevel: number, hammer: EquippedHammer = 'standard'): number =>
  Math.round((1 - rarityOdds(luckLevel, hammer).COMMON) * 100);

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
export const xpForLevel = priceSeries(40, 1.18);
export const ROAD_MAX_LEVEL = 40;
/** A coin reward never feels tiny: at least 50 cracks' worth of the current place. */
export const rewardCoins = (amount: number, tier: number): number =>
  niceCoins(Math.max(amount, getTier(tier).baseValue * 50));

export function eraForLevel(level: number): number {
  for (let i = ERAS.length - 1; i >= 0; i--) if (level >= ERAS[i]!.minLevel) return i;
  return 0;
}

/** Standard-hammer look by hammer level: 5 tiers. */
export function hammerLookForLevel(L: number): HammerVisual {
  if (L >= 20) return 'plasma';
  if (L >= 15) return 'gold';
  if (L >= 10) return 'brass';
  if (L >= 5) return 'iron';
  return 'wood';
}
export const HAMMER_LOOK_LEVELS: Array<{ visual: HammerVisual; level: number; name: string }> = [
  { visual: 'wood', level: 1, name: 'Wood Mallet' },
  { visual: 'iron', level: 5, name: 'Iron Pick' },
  { visual: 'brass', level: 10, name: 'Brass Artisan' },
  { visual: 'gold', level: 15, name: 'Golden Sledge' },
  { visual: 'plasma', level: 20, name: 'Prism Plasma' },
];
export const hammerVisual = (L: number, equipped: EquippedHammer): HammerVisual =>
  equipped === 'standard' ? hammerLookForLevel(L) : equipped;

// ---------- Global multipliers & values ----------
export const SHELF_BONUS = 0.25;
export const shelfMult = (claimed: number): number => 1 + SHELF_BONUS * claimed;
export const SHARD_BONUS = 0.5;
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

export function offlineEarnings(o: {
  chiselLevel: number; elapsedMs: number; tier: number; hammerLevel: number; stars: number; globalMult: number;
}): number {
  if (o.chiselLevel <= 0 || !(o.elapsedMs >= OFFLINE_MIN_SECONDS * 1000)) return 0;
  const seconds = Math.min(o.elapsedMs / 1000, offlineCapHours(o.chiselLevel) * 3600);
  const perStrike =
    getTier(o.tier).baseValue * hammerValueMult(o.hammerLevel) * masteryMult(o.stars) * o.globalMult;
  return niceCoins((seconds / chiselInterval(o.chiselLevel)) * perStrike * OFFLINE_EFFICIENCY);
}

// ---------- Prestige ----------
export const PRESTIGE_TIER = 6;
export const PRESTIGE_DIVISOR = 50_000_000;
export const prestigeShards = (lifetimeCoins: number, totalShards: number): number =>
  Math.max(0, Math.floor(Math.sqrt(Math.max(0, lifetimeCoins) / PRESTIGE_DIVISOR)) - totalShards);
/** Lifetime coins at which the projected shard count goes up by one more. */
export const nextShardAt = (lifetimeCoins: number, totalShards: number): number => {
  const k = totalShards + prestigeShards(lifetimeCoins, totalShards) + 1;
  return k * k * PRESTIGE_DIVISOR;
};

// ---------- Gems, chests, goals ----------
export const JACKPOT_GEMS = 1;
export const PRISM_BONUS_GEMS = 1;
export const MEGA_GEMS = 5;
export const DISCOVERY_GEMS: Record<Rarity, number> = { COMMON: 1, RARE: 3, EPIC: 5, MYTHIC: 10 };
export const SHELF_GEMS = 30;
export const CAT_GEMS = 2;
export const CAT_COOLDOWN = 45; // seconds
export const CHEST_EVERY = 40;
export const GOAL_SLOTS = 3;
