/**
 * Every economy and feel number in the game (places open over about ten hours, the third inside half an
 * hour since v7; artisan level 60 takes about a day of play).
 * Modules import from here; no magic numbers elsewhere. tests/pacing.test.ts guards the pacing.
 */
import { ERAS, getTier, MAX_TIER } from '../data/catalog';
import type {
  EquippedHammer, HammerVisual, HitGrade, Rarity, RockTrait, SkillId, UpgradeKind, Zones,
} from '../shared/types';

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

/**
 * Two significant figures (the finer price tags of the late game, where the ladder's steps are too wide),
 * above `prev`. With `halves`, prices from 1 to 2 also stop halfway (1.05, 1.15), for curves so slow that
 * a tenth would be a jump.
 */
function twoFigures(n: number, prev: number, halves: boolean): number {
  const step = (v: number): number => {
    const mag = 10 ** Math.floor(Math.log10(v));
    return halves && v < 2 * mag ? mag / 20 : mag / 10;
  };
  return Math.max(Math.round(n / step(n)) * step(n), prev + step(prev));
}

const HALF_STEP_BELOW = 1.1;

/**
 * A strictly increasing series of price tags that grows by `growth` a step. From each knee on it grows
 * by that knee's rate instead, in two-figure prices.
 */
function priceSeries(first: number, growth: number, knees: Array<[step: number, growth: number]> = []): (step: number) => number {
  const cache: number[] = [nice(first)];
  let raw = first;
  return (step) => {
    const n = Math.max(1, Math.min(999, Math.floor(step)));
    while (cache.length < n) {
      const prev = cache[cache.length - 1]!;
      let rate = growth;
      let fine = false;
      for (const [from, late] of knees) {
        if (cache.length + 1 < from) break;
        rate = late;
        fine = true;
      }
      raw *= rate;
      cache.push(fine ? twoFigures(raw, prev, rate < HALF_STEP_BELOW) : Math.max(nice(raw), niceAbove(prev)));
    }
    return cache[n - 1]!;
  };
}

// ---------- Timing / pacing ----------
export const MAX_DT = 0.05;
export const SWING_TIME = 0.12; // tap -> impact (s)
export const SPLIT_TIME = 1.45; // final impact -> next geode, for a plain find (see showTime in find.ts)
export const FEVER_SPLIT_TIME = 0.5;
export const HIT_RECOVER_TIME = 0.2; // between Mega-Geode hits
export const SPAWN_TIME = 0.4; // drop-in; taps accepted from half of this
export const MEGA_EVERY = 10;
export const MEGA_HITS = 3;
export const MEGA_BURST = 2;
export const MEGA_SPEEDUP = 1.1; // needle speed factor per hit already landed
export const FEVER_EVERY = 20;
export const FEVER_EVERY_CRUSHER = 15;
export const FEVER_DURATION = 8;
export const FEVER_PAYOUT = 2;
export const FEVER_ROCK_XP = 2; // for each small rock broken in the frenzy
export const FEVER_ROCKS_PER_GEM = 3;
export const FEVER_NEEDLE_SPEED = 0.8;
export const FEVER_ZONE_MULT = 2;
export const AUTOSAVE_SECONDS = 5;
export const GUARD_COOLDOWN = 20;
export const TUTORIAL_NEEDLE_SPEED = 0.8;
export const TUTORIAL_DONE = 99;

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
/** A stone won through all its cuts keeps the light a little longer. */
export const RECUT_FULL_TIME = 1.5;
/** Seconds the cut crystal is shown off after banking, before the next rock drops. */
export const RECUT_BANK_TIME = 0.9;
/**
 * The three cuts. `win` multiplies what is in hand; `window` and `speed` scale RECUT_WINDOW and
 * RECUT_DIAL_SPEED. For a player who hits the first window 70% of the time the second cut is about
 * even (0.97 of banking) and the third a true gamble (0.70), as a miss always pays half the first value.
 */
export const RECUT_STEPS: ReadonlyArray<{ win: number; window: number; speed: number }> = [
  { win: RECUT_WIN_MULT, window: 1, speed: 1 },
  { win: 1.6, window: 0.8, speed: 1.1 },
  { win: 1.6, window: 0.64, speed: 1.3 },
];
/** Coins in hand after `cuts` clean cuts of a find worth `value`. */
export const recutWorth = (value: number, cuts: number): number =>
  cuts <= 0 ? value : Math.max(1, niceCoins(RECUT_STEPS.slice(0, cuts).reduce((v, s) => v * s.win, value)));
/** What a miss at any cut leaves. */
export const recutLeft = (value: number): number => Math.max(1, niceCoins(value * RECUT_FAIL_MULT));

// ---------- Upgrades ----------
/**
 * The first buys are cheap (the tutorial needs one), then 23% a level up to Power 15. From there the
 * curve runs through these prices, each about five to eight minutes of what a player earns when they get
 * there (v7), so the next level is always in sight. Past the last one it grows 4.5% a level: at 3%, about
 * what a level adds to the pay, any raise in income would buy levels without end.
 */
const EARLY_POWER = [60, 120, 250, 400];
const POWER_ANCHORS: Array<[level: number, price: number]> = [
  [15, 6_000], [25, 200_000], [35, 3e6], [45, 3e7], [55, 1.8e8], [65, 6.5e8], [75, 2.2e9], [95, 8e9], [110, 1.8e10],
  [120, 9e10],
];
export const POWER_LATE_GROWTH = 1.045;
const powerPrice = priceSeries(300, 1.23, [
  ...POWER_ANCHORS.slice(1).map(([level, price], i): [number, number] => {
    const [from, low] = POWER_ANCHORS[i]!;
    return [from + 1, (price / low) ** (1 / (level - from))];
  }),
  [POWER_ANCHORS[POWER_ANCHORS.length - 1]![0] + 1, POWER_LATE_GROWTH],
]);
export const hammerCost = (level: number): number => EARLY_POWER[Math.max(1, Math.floor(level)) - 1] ?? powerPrice(level);

/** The price curve before v4: 23% a level to Power 60, then 7.5%. Only used to carry old saves over. */
const v3PowerPrice = priceSeries(300, 1.23, [[61, 1.075]]);
/**
 * Power is dearer per level since v4. A save from before keeps every level, and this many of them are
 * left out of the price and of the rank maximum, so its next level costs about what it did before.
 */
export function legacyPowerCredit(level: number): number {
  if (level <= EARLY_POWER.length) return 0;
  const was = v3PowerPrice(level);
  let same = 1;
  while (same < level && hammerCost(same + 1) <= was) same++;
  return level - same;
}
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

/** Fortune and Buddy turn steeper part of the way up, so there is still something to save for late on. */
export const luckCost = priceSeries(600, 1.55, [[13, 1.76]]);
export const chiselCost = priceSeries(1_700, 1.8, [[9, 2]]);
/** Price of the upgrade from the current level (level 0 buys the unlock). */
export const chiselUpgradeCost = (current: number): number => chiselCost(current + 1);

// ---------- Buddies: they chip the waiting rock, only the player's hit opens it ----------
/** Past this level a buddy would gain nothing, so no more are sold. */
export const CHISEL_MAX = 20;
/** Seconds between chips: 3.0s at level 1, a tenth faster every level; Buddy Trainer shortens it further. */
export const chiselInterval = (L: number, trainer = 0): number =>
  L <= 0 ? 0 : ((31 - Math.min(CHISEL_MAX, L)) / 10) * (1 - TRAINER_STEP * trainer);
/** Most chips one rock can hold: 3, then one more at levels 5, 10 and 15. */
export const buddyChipMax = (L: number): number => (L <= 0 ? 0 : Math.min(6, 3 + Math.floor(L / 5)));
/**
 * Extra payout of a fully chipped rock: +11% at level 1, one point a level to +18% at level 8, then two
 * points a level (the prices are steeper there) to +42% at level 20.
 */
export const BUDDY_BIG_STEP_AFTER = 8;
export const buddyFullBonus = (L: number): number =>
  L <= 0 ? 0 : (10 + Math.min(CHISEL_MAX, L) + Math.max(0, Math.min(CHISEL_MAX, L) - BUDDY_BIG_STEP_AFTER)) / 100;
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
/** The price of Power from level `from` up to `level` in one go; `credit` as in legacyPowerCredit. */
export function priceTo(level: number, from: number, credit = 0): number {
  let sum = 0;
  for (let l = from; l < level; l++) sum += hammerCost(l - credit);
  return sum;
}
/**
 * Power's maximum rises with the artisan's rank: from `level` on, Power can be bought up to `cap`.
 * The last entry lifts the limit for good.
 */
export const POWER_CAPS: ReadonlyArray<{ level: number; cap: number }> = [
  { level: 1, cap: 15 }, { level: 5, cap: 28 }, { level: 10, cap: 45 }, { level: 15, cap: 60 },
  { level: 20, cap: 85 }, { level: 25, cap: 120 }, { level: 30, cap: 150 }, { level: 35, cap: 200 },
  { level: 40, cap: Infinity },
];
export function powerCap(artisanLevel: number): number {
  let cap = POWER_CAPS[0]!.cap;
  for (const c of POWER_CAPS) if (artisanLevel >= c.level) cap = c.cap;
  return cap;
}

/** The highest level there is at any rank (Infinity for Power; see powerCap for the rank limit). */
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

export function perfectHalf(
  L: number, opts: { fever?: boolean; hammer?: EquippedHammer; missStreak?: number; steady?: number } = {},
): number {
  let half = Math.min(0.15, 0.075 + 0.003 * (L - 1));
  half *= 1 + STEADY_STEP * (opts.steady ?? 0);
  if (opts.hammer === 'cosmic') half *= 1.2;
  if ((opts.missStreak ?? 0) >= MISS_ASSIST_AFTER) half += MISS_ASSIST_BONUS;
  if (opts.fever) half *= FEVER_ZONE_MULT;
  return Math.min(PERFECT_CAP, half);
}

export function jackpotHalf(L: number, hammer: EquippedHammer = 'standard'): number {
  const half = Math.min(0.036, 0.022 + 0.0007 * (L - 1));
  return hammer === 'prism' ? half * 1.35 : half;
}

export function zonesFor(
  opts: { hammerLevel: number; hammer: EquippedHammer; fever: boolean; missStreak: number; steady?: number },
): Zones {
  const perfect = perfectHalf(opts.hammerLevel, opts);
  return {
    center: 0.5,
    second: null,
    jackpotHalf: jackpotHalf(opts.hammerLevel, opts.hammer),
    perfectHalf: perfect,
    goodHalf: Math.max(GOOD_HALF, perfect + 0.08),
  };
}

export function gradeForNeedle(needle: number, z: Zones): HitGrade {
  let d = Math.abs(needle - z.center);
  // the second green of a twin pattern may be narrower: measure it on the first one's scale
  if (z.second) d = Math.min(d, Math.abs(needle - z.second.center) / z.second.scale);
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

/** What a streak pays from each step of the ladder on (src/game/streak.ts holds the prizes). */
export const STREAK_LADDER: ReadonlyArray<readonly [number, number]> = [
  [5, 1.5], [10, 1.7], [15, 1.8], [20, 1.9], [30, 2.1], [50, 2.6],
];

export function streakMult(streak: number, combo = 0): number {
  let mult = 1 + 0.1 * Math.min(4, Math.max(0, streak));
  for (const [at, pays] of STREAK_LADDER) if (streak >= at) mult = pays;
  // Combo Master adds x0.25 per rank on top: from 10 in a row, 12 and 14.
  for (let r = Math.min(SKILL_MAX.combo, combo); r > 0; r--) if (streak >= 8 + 2 * r) return mult + COMBO_STEP * r;
  return mult;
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
/** Fortune stars: what coins buy once Fortune is at its last level. Each adds this share to the Mythic chance. */
export const FORTUNE_STARS_MAX = 10;
export const FORTUNE_STAR_STEP = 0.02;
export const FORTUNE_STAR_PLACE = 6;
/** What a minute of play pays from place 6 on, in plain cracks there (measured on the simulated player). */
const MINUTE_CRACKS = [800, 1000, 1300, 1400] as const;
/** In plain cracks at the newest place: ten minutes of pay for the first star, fifteen for the last. */
export const fortuneStarCracks = (owned: number, place: number): number =>
  Math.round((10 + (5 * owned) / (FORTUNE_STARS_MAX - 1)) * MINUTE_CRACKS[Math.max(0, Math.min(3, place - FORTUNE_STAR_PLACE))]!);

export function rarityOdds(luckLevel: number, hammer: EquippedHammer = 'standard', stars = 0): Record<Rarity, number> {
  const percent = RARE_BASE_PERCENT + Math.max(0, Math.min(LUCK_MAX, luckLevel) - 1);
  const rare = (percent / 100) * (hammer === 'lucky' ? LUCKY_ODDS_BONUS : 1);
  const more = rare * RARE_SHARE.MYTHIC * FORTUNE_STAR_STEP * stars;
  return {
    COMMON: 1 - rare - more,
    RARE: rare * RARE_SHARE.RARE,
    EPIC: rare * RARE_SHARE.EPIC,
    MYTHIC: rare * RARE_SHARE.MYTHIC + more,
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
export const ARTISAN_MAX = 60;
/**
 * XP to go from `level` to the next: a straight line, so late levels stay reachable.
 * From ARTISAN_MAX on it is the price of each Mastery Star.
 */
export const XP_FIRST = 100;
export const XP_STEP = 190;
export const xpForLevel = (level: number): number =>
  XP_FIRST + XP_STEP * (Math.min(ARTISAN_MAX, Math.max(1, Math.floor(level))) - 1);
export const ROAD_MAX_LEVEL = ARTISAN_MAX;
/** Coins added by each Mastery Star, without end. */
export const MASTERY_STAR_BONUS = 0.01;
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
/** What each full row of Radiant crystals adds to all coins, for good. */
export const RADIANT_ROW_BONUS = 0.03;
export const shelfMult = (claimed: number): number => 1 + SHELF_BONUS * claimed;
export const SHARD_BONUS = 0.2;
export const shardMult = (totalShards: number): number => 1 + SHARD_BONUS * totalShards;
const HAMMER_COINS: Partial<Record<EquippedHammer, number>> = { magnet: 1.25, cosmic: 1.5, drill: 1.3, ember: 1.4, starfall: 1.7 };
export const hammerCoinMult = (h: EquippedHammer): number => HAMMER_COINS[h] ?? 1;
/** Perks of the Deep Dig hammers. */
export const DRILL_CHEST_STEP = 10;
export const EMBER_FEVER_BONUS = 4; // seconds
export const STARFALL_GOLDEN_MULT = 2;

export function globalCoinMult(o: {
  shelfCount: number; totalShards: number; hammer: EquippedHammer;
  hammerMastery?: number; crystalStars?: number; masteryStars?: number; radiantRows?: number;
}): number {
  // a full Radiant row counts like one more shelf
  return (shelfMult(o.shelfCount) + RADIANT_ROW_BONUS * (o.radiantRows ?? 0)) * shardMult(o.totalShards) * hammerCoinMult(o.hammer) *
    (1 + HAMMER_MASTERY_BONUS * (o.hammerMastery ?? 0)) *
    (1 + CRYSTAL_STAR_BONUS * (o.crystalStars ?? 0)) *
    (1 + MASTERY_STAR_BONUS * (o.masteryStars ?? 0));
}

// ---------- Local expert ----------
export const EXPERT_BASE = 0.4;
export const EXPERT_STEP = 0.15;
/** What a place pays by itself, its stars counted. */
const placeWorth = (tier: number, stars: number): number => getTier(tier).baseValue * masteryMult(stars);
/**
 * An old place pays a share of the best open one: 40%, and 15% more for each star after the first, so
 * five stars there pay in full. Never less than its own worth, and 1 at the best place itself.
 */
export function expertShare(tier: number, stars: number, best?: { tier: number; stars: number }): number {
  if (!best || best.tier <= tier) return 1;
  const own = placeWorth(tier, stars) / placeWorth(best.tier, best.stars);
  return Math.max(own, Math.min(1, EXPERT_BASE + EXPERT_STEP * (stars - 1)));
}
function placePay(tier: number, stars: number, best?: { tier: number; stars: number }): number {
  if (!best || best.tier <= tier) return placeWorth(tier, stars);
  return expertShare(tier, stars, best) * placeWorth(best.tier, best.stars);
}

export function crackValue(o: {
  tier: number; hammerLevel: number; grade: HitGrade; rarity: Rarity; stars: number;
  streak: number; globalMult: number; fever?: boolean; mega?: boolean; golden?: boolean; boost?: boolean;
  /** Overrides GRADE_MULT[grade], used for the Mega-Geode average. */
  gradeMult?: number;
  /** Combo Master rank. */
  combo?: number;
  /** Any further multiplier: skills, special rocks. */
  bonus?: number;
  /** The best open place and its stars: an older one pays a share of it. */
  best?: { tier: number; stars: number };
}): number {
  const v =
    placePay(o.tier, o.stars, o.best) *
    hammerValueMult(o.hammerLevel) *
    (o.gradeMult ?? GRADE_MULT[o.grade]) *
    RARITY_MULT[o.rarity] *
    streakMult(o.streak, o.combo) *
    (o.bonus ?? 1) *
    o.globalMult *
    (o.fever ? FEVER_PAYOUT : 1) *
    (o.mega ? MEGA_BURST : 1) *
    (o.golden ? GOLDEN_MULT : 1) *
    (o.boost ? BOOST_MULT : 1);
  return Math.max(1, niceCoins(v));
}

/** What a plain Good crack of a common geode pays with these upgrades: the "coins per crack" on screen. */
export const crackWorth = (o: {
  tier: number; hammerLevel: number; stars: number; globalMult: number; best?: { tier: number; stars: number };
}): number =>
  crackValue({ ...o, grade: 'GOOD', rarity: 'COMMON', streak: 0 });

/** A coin reward of this many cracks, as a clean price-tag number. */
export const crackReward = (cracks: number, worth: number): number => nice(cracks * worth);

// ---------- Prestige ----------
export const PRESTIGE_TIER = 6;
export const PRESTIGE_DIVISOR = 19_000_000;
/** A fourth root: lifetime coins grow a hundredfold after T6, the shard count only about threefold. */
/**
 * How far the way to the next place is, 0 to 1: all that was ever earned, from what the last place left behind to
 * about what the next one takes. Buying never sets it back, and it moves about evenly with the time played. Only the price in the purse makes it 1.
 */
export function placeWay(coins: number, lifetimeCoins: number, cost: number, lastCost: number): number {
  if (coins >= cost) return 1;
  // after starting over the lifetime says nothing any more
  if (lifetimeCoins > cost * 4) return Math.min(0.95, coins / cost);
  const all = lifetimeCoins / 1.5;
  const way = lastCost > 0 ? Math.log(Math.max(1, all / lastCost)) / Math.log(cost / lastCost) : Math.sqrt(all / cost);
  return Math.min(0.95, way);
}

const shardsFor = (lifetimeCoins: number, divisor: number): number =>
  Math.floor(Math.sqrt(Math.sqrt(Math.max(0, lifetimeCoins) / divisor)) + 1e-9);
/** `floor` is what a save had already earned before the price went up (see legacyShardFloor). */
export const prestigeShards = (lifetimeCoins: number, totalShards: number, floor = 0): number =>
  Math.max(0, Math.max(shardsFor(lifetimeCoins, PRESTIGE_DIVISOR), floor) - totalShards);
/** Shards cost 12M at first and 16M in version 7: what an older save had earned by then stays earned. */
export const legacyShardFloor = (lifetimeCoins: number, version7 = false): number =>
  shardsFor(lifetimeCoins, version7 ? 16_000_000 : 12_000_000);
/** Lifetime coins at which the projected shard count goes up by one more. */
export const nextShardAt = (lifetimeCoins: number, totalShards: number, floor = 0): number => {
  const k = totalShards + prestigeShards(lifetimeCoins, totalShards, floor) + 1;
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
/** A chest holds a vault key this often, and the fourth in a row without one always does. */
export const CHEST_KEY_CHANCE = 0.25;
export const CHEST_KEY_SURE = 4;

// ---------- Skills ----------
export const SKILL_MAX: Record<SkillId, number> = {
  steady: 5, heavy: 5, combo: 3, keen: 5, appraiser: 5, hunter: 5, scholar: 5, fever: 5, trainer: 3,
};
/** Points that can ever be spent; one is earned per artisan level from 2 until then. */
export const SKILL_POINTS_MAX = Object.values(SKILL_MAX).reduce((a, b) => a + b, 0);
/** Artisan level that opens each row. */
export const SKILL_ROW_LEVELS = [1, 10, 20];
export const RESPEC_GEMS = 100;
export const STEADY_STEP = 0.04; // wider Perfect zone per rank
export const HEAVY_STEP = 0.04; // Perfect and Jackpot pay
export const COMBO_STEP = 0.25; // streak bonus per extra step
export const KEEN_STEP = 0.1; // more golden geodes
export const APPRAISER_STEP = 0.03; // repeat crystals
export const HUNTER_STEP = 3; // cracks off each chest
export const SCHOLAR_STEP = 0.04; // XP
export const FEVER_HEART_STEP = 0.6; // seconds of Gold Fever
export const TRAINER_STEP = 0.1; // shorter time between chips

export const heavyMult = (rank: number, grade: HitGrade): number =>
  grade === 'PERFECT' || grade === 'JACKPOT' ? 1 + HEAVY_STEP * rank : 1;
export const goldenChance = (keen: number, hammer: EquippedHammer = 'standard'): number =>
  GOLDEN_CHANCE * (1 + KEEN_STEP * keen) * (hammer === 'starfall' ? STARFALL_GOLDEN_MULT : 1);
export const appraiserMult = (rank: number, repeat: boolean): number => (repeat ? 1 + APPRAISER_STEP * rank : 1);
export const chestNeed = (hunter: number, hammer: EquippedHammer = 'standard'): number =>
  CHEST_EVERY - HUNTER_STEP * hunter - (hammer === 'drill' ? DRILL_CHEST_STEP : 0);
export const xpMult = (scholar: number): number => 1 + SCHOLAR_STEP * scholar;
export const feverDuration = (rank: number, hammer: EquippedHammer = 'standard'): number =>
  FEVER_DURATION + FEVER_HEART_STEP * rank + (hammer === 'ember' ? EMBER_FEVER_BONUS : 0);

// ---------- Special rocks ----------
export const TRAIT_CHANCE = 1 / 9;
export const TRAIT_PLACE: Record<RockTrait, number> = { studded: 1, volatile: 3, armored: 4, twin: 5 };
/**
 * The first gem-studded rock is not left to chance: it is the first ordinary rock after this many
 * cracks. The first place has no special rocks before it.
 */
export const STUDDED_INTRO_CRACKS = 15;
/** Kept in SaveState.tips once that rock has been cracked. */
export const STUDDED_INTRO_DONE = 'seen-studded';
export const traitsAt = (tier: number): RockTrait[] =>
  (Object.keys(TRAIT_PLACE) as RockTrait[]).filter((t) => tier >= TRAIT_PLACE[t]);
export const STUDDED_GEMS_MAX = 3;
export const VOLATILE_WIN_MULT = 3;
export const VOLATILE_MISS_MULT = 0.5;
/** A volatile rock is harder to hit: the needle sweeps this much faster while it waits. */
export const VOLATILE_SPEED = 1.35;
export const ARMORED_HITS = 2;
export const ARMORED_MULT = 2.5;
export const traitMult = (trait: RockTrait | null, grade: HitGrade): number => {
  if (trait === 'armored') return ARMORED_MULT;
  if (trait !== 'volatile') return 1;
  if (grade === 'MISS') return VOLATILE_MISS_MULT;
  return grade === 'GOOD' ? 1 : VOLATILE_WIN_MULT;
};

// ---------- Hammer mastery and crystal stars ----------
/** Cracks made with a hammer at which it reaches mastery level 1 to 5. */
export const HAMMER_MASTERY_AT = [50, 150, 400, 1000, 2500];
export const HAMMER_MASTERY_BONUS = 0.02;
export const hammerMasteryLevel = (cracks: number): number => HAMMER_MASTERY_AT.filter((n) => cracks >= n).length;
/** Finds of one crystal at which it earns its bronze, silver and gold star. */
export const CRYSTAL_STAR_AT = [1, 5, 25];
export const CRYSTAL_STAR_BONUS = 0.001;
export const crystalStarsFor = (finds: number): number => CRYSTAL_STAR_AT.filter((n) => finds >= n).length;
