/**
 * Every economy and feel number in the game (Appendix B of the design spec).
 * Owned by the lead orchestrator. Modules import from here; no magic numbers elsewhere.
 */
import { ERAS, getTier, MAX_TIER } from '../data/catalog';
import type { EquippedHammer, HammerVisual, HitGrade, Rarity, Zones } from '../shared/types';

// ---------- Timing / pacing ----------
export const MAX_DT = 0.05;
export const SWING_TIME = 0.11; // tap -> impact (s)
export const SPLIT_TIME = 1.35; // final impact -> next geode
export const FEVER_SPLIT_TIME = 0.42;
export const HIT_RECOVER_TIME = 0.18; // between Mega-Geode hits
export const SPAWN_TIME = 0.34; // drop-in; taps accepted from half of this
export const MEGA_EVERY = 5;
export const MEGA_HITS = 3;
export const MEGA_BURST = 3.5;
export const MEGA_SPEEDUP = 1.15; // needle speed factor per hit already landed
export const FEVER_EVERY = 10;
export const FEVER_EVERY_CRUSHER = 7;
export const FEVER_DURATION = 6;
export const FEVER_PAYOUT = 3;
export const FEVER_NEEDLE_SPEED = 0.62;
export const FEVER_ZONE_MULT = 2;
export const AUTOSAVE_SECONDS = 5;
export const CHISEL_PLAYER_GRACE = 1.6; // auto-chisel waits this long after a player tap
export const GUARD_COOLDOWN = 20;

/** Full left-right-left needle cycles per second. */
export const needleSpeed = (tier: number): number => 0.6 + 0.035 * (Math.min(MAX_TIER, tier) - 1);

// ---------- Re-cut ----------
export const RECUT_WIN_MULT = 2.5;
export const RECUT_FAIL_MULT = 0.5;
export const RECUT_OFFER_SECONDS = 6;
export const RECUT_OFFER_ARM = 0.6; // taps this soon after an offer appears are ignored
export const RECUT_DIAL_SPEED = 4.2; // rad/s
export const RECUT_WINDOW = 1.0; // rad
export const RECUT_TIMEOUT = 7; // dial ignored this long -> sells at face value
export const RECUT_RESULT_TIME = 0.9;

// ---------- Upgrades ----------
export const hammerCost = (L: number): number => Math.floor(40 * Math.pow(1.36, L - 1));
export const hammerValueMult = (L: number): number => 1 + 0.28 * (L - 1);
export const luckCost = (L: number): number => Math.floor(75 * Math.pow(1.42, L - 1));
export const chiselCost = (L: number): number => Math.floor(150 * Math.pow(1.5, Math.max(1, L) - 1));
/** Price of the upgrade from the current level (level 0 buys the unlock at L=1 price). */
export const chiselUpgradeCost = (current: number): number => chiselCost(current + 1);
export const chiselInterval = (L: number): number => (L <= 0 ? 0 : Math.max(0.9, 4.2 - 0.28 * (L - 1)));
export const offlineCapHours = (L: number): number => (L <= 0 ? 0 : Math.min(8, 2 + 0.5 * (L - 1)));
export const OFFLINE_EFFICIENCY = 0.5;
export const OFFLINE_MIN_CLAIM = 10;
export const OFFLINE_MIN_SECONDS = 30;

// ---------- Timing zones ----------
export const GOOD_HALF = 0.3;
export const MISS_ASSIST_AFTER = 3;
export const MISS_ASSIST_BONUS = 0.022;
export const PERFECT_CAP = 0.24;

export function perfectHalf(L: number, opts: { fever?: boolean; hammer?: EquippedHammer; missStreak?: number } = {}): number {
  let half = Math.min(0.16, 0.055 + 0.004 * (L - 1));
  if (opts.hammer === 'cosmic') half *= 1.2;
  if ((opts.missStreak ?? 0) >= MISS_ASSIST_AFTER) half += MISS_ASSIST_BONUS;
  if (opts.fever) half *= FEVER_ZONE_MULT;
  return Math.min(PERFECT_CAP, half);
}

export function jackpotHalf(L: number, hammer: EquippedHammer = 'standard'): number {
  const half = Math.min(0.032, 0.014 + 0.001 * (L - 1));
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
export const GRADE_MULT: Record<HitGrade, number> = { MISS: 0.25, GOOD: 1, PERFECT: 3, JACKPOT: 6 };
export const RARITY_MULT: Record<Rarity, number> = { COMMON: 1, RARE: 2.2, EPIC: 4.5, MYTHIC: 10 };
export const GRADE_XP: Record<HitGrade, number> = { MISS: 2, GOOD: 6, PERFECT: 12, JACKPOT: 24 };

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
const BASE_WEIGHTS: Record<Rarity, number> = { COMMON: 78, RARE: 17, EPIC: 4.2, MYTHIC: 0.8 };
export const LUCK_STEP = 0.07; // each luck level adds 7% to non-common weights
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

export const teaserChance = (hammer: EquippedHammer): number => (hammer === 'lucky' ? 0.65 : 0.55);

// ---------- Artisan ----------
export const xpForLevel = (A: number): number => Math.floor(60 * Math.pow(1.3, A - 1));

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
  streak: number; globalMult: number; fever?: boolean; mega?: boolean;
}): number {
  const v =
    getTier(o.tier).baseValue *
    hammerValueMult(o.hammerLevel) *
    GRADE_MULT[o.grade] *
    RARITY_MULT[o.rarity] *
    masteryMult(o.stars) *
    streakMult(o.streak) *
    o.globalMult *
    (o.fever ? FEVER_PAYOUT : 1) *
    (o.mega ? MEGA_BURST : 1);
  return Math.max(1, Math.floor(v));
}

export function offlineEarnings(o: {
  chiselLevel: number; elapsedMs: number; tier: number; hammerLevel: number; stars: number; globalMult: number;
}): number {
  if (o.chiselLevel <= 0 || !(o.elapsedMs >= OFFLINE_MIN_SECONDS * 1000)) return 0;
  const seconds = Math.min(o.elapsedMs / 1000, offlineCapHours(o.chiselLevel) * 3600);
  const perStrike =
    getTier(o.tier).baseValue * hammerValueMult(o.hammerLevel) * masteryMult(o.stars) * o.globalMult;
  return Math.floor((seconds / chiselInterval(o.chiselLevel)) * perStrike * OFFLINE_EFFICIENCY);
}

// ---------- Prestige ----------
export const PRESTIGE_TIER = 6;
export const PRESTIGE_DIVISOR = 250_000;
export const prestigeShards = (lifetimeCoins: number, totalShards: number): number =>
  Math.max(0, Math.floor(Math.sqrt(Math.max(0, lifetimeCoins) / PRESTIGE_DIVISOR)) - totalShards);
/** Lifetime coins at which the projected shard count goes up by one more. */
export const nextShardAt = (lifetimeCoins: number, totalShards: number): number => {
  const k = totalShards + prestigeShards(lifetimeCoins, totalShards) + 1;
  return k * k * PRESTIGE_DIVISOR;
};

// ---------- Gems ----------
export const JACKPOT_GEMS = 1;
export const PRISM_BONUS_GEMS = 1;
export const MEGA_GEMS = 3;
export const DISCOVERY_GEMS: Record<Rarity, number> = { COMMON: 1, RARE: 2, EPIC: 4, MYTHIC: 10 };
export const LEVEL_UP_GEMS = 4;
export const SHELF_GEMS = 30;
export const CAT_GEMS = 2;
export const CAT_COOLDOWN = 45; // seconds
