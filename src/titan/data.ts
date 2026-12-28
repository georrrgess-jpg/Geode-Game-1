/** The Titans and every number of their fights. The rules that use them are in fight.ts and model.ts. */
import { crackCoins } from '../data/rewards';
import type { Reward } from '../shared/types';
import type { TitanDef, TitanRank } from './types';

export type Phase = 0 | 1 | 2;

/** Cracks at a place that wake its Titan at rank I, II and III: its mastery stars 2, 3 and 4. */
export const TITAN_WAKE = [25, 100, 300] as const;
export const TITAN_HP = 44;
export const RANKS: readonly TitanRank[] = [1, 2, 3];

// ---------- Phases ----------
export const PHASE_SPOTS = [6, 8, 10] as const;
export const SPOT_COUNT = PHASE_SPOTS[0] + PHASE_SPOTS[1] + PHASE_SPOTS[2];
/** Spots that come together. */
export const PHASE_GROUP = [1, 2, 2] as const;
export const PHASE_REST = 0.9;
/**
 * A spot glows this long before its ring starts: time to see where to tap next, for a pair in which
 * order, and which of three is the decoy. The glow starts the moment the spots before it are spent.
 */
export const GLOW_TIME = [0.9, 1.4, 1.4] as const;
/** The second spot of a pair opens this long after the first. */
export const PAIR_DELAY = 0.35;
/** Everything between two rings runs this much faster in the last phase. */
export const PHASE_PACE = [1, 1, 0.85] as const;

// ---------- Rings ----------
export const RING_START = 2.6;
const CLOSE_BASE = 1.15;
const CLOSE_PER_TIER = 0.03;
const CLOSE_PHASE = [1, 0.85, 0.72] as const;
const CLOSE_RANK = [1, 0.88, 0.78] as const;
const CLOSE_MIN = 0.55;

/** Seconds from a ring appearing to it closing for good. */
export const closeTime = (tier: number, phase: Phase, rank: TitanRank = 1): number =>
  Math.max(CLOSE_MIN, (CLOSE_BASE - CLOSE_PER_TIER * (tier - 1)) * CLOSE_PHASE[phase] * CLOSE_RANK[rank - 1]!);

// ---------- Decoys and drift ----------
export const DECOY_RANK = 2;
/** Which pairs of each phase have a decoy beside them; it opens together with the first of the pair. */
export const DECOY_PAIRS: readonly (readonly number[])[] = [[], [1, 3], [0, 2, 3]];
/** From rank III on, the spots move toward the Titan's next anchor while open, from this phase on. */
export const DRIFT_RANK = 3;
export const DRIFT_PHASE = 1;
/** Picture widths a second. */
export const DRIFT_SPEED = 0.12;

// ---------- Taps ----------
/** In widths of the Titan picture. */
export const SPOT_RADIUS = 0.11;
/** How far the ring may be from 1, the size of the spot itself. */
export const PERFECT_BAND = 0.12;
export const GOOD_BAND = 0.3;
export const DAMAGE = { MISS: 0, GLANCE: 1, GOOD: 2, PERFECT: 3 } as const;
/** The most display delay a tap may be excused for. */
export const MAX_TAP_LATE = 0.08;
/** A longer frame than this slows the fight down, so a hitch never closes a ring unseen. */
export const MAX_STEP = 0.1;
/** Score for every weak spot that never had to open. */
export const EARLY_WIN_SCORE = 2;

// ---------- Prizes ----------
/** Percent added to all coins for good by beating rank II, and again by rank III. */
export const RANK_COIN_PERCENT = 5;
/** The hammer skin given once, to whoever has beaten every Titan. */
export const TITAN_FIST = 'titanfist';

/** Coins of a first win at each Titan's place, in plain cracks there: about six minutes of pay as the place opens. */
export const FIRST_WIN_CRACKS = [300, 600, 700, 1800, 2000, 2000, 3200, 4700] as const;

/** Gems for each star of a duel, the first time it is won. */
export const STAR_GEMS = 10;
/** Flames left at the end that make the second star. */
export const STAR_FLAMES = 3;
/** Losses in a row at a stage from which slower blows are offered. */
export const SLOWER_AFTER = 2;

export interface RankPrize {
  rewards: Reward[];
  /** Added to all coins for good: 0.05 or nothing. */
  coinBonus: number;
  trophy: boolean;
}

/** What beating a rank for the first time pays. A replay and a loss pay nothing. */
export function rankPrize(tier: number, rank: TitanRank): RankPrize {
  if (rank === 1) {
    return { rewards: [{ kind: 'keys', amount: 3 }, crackCoins(FIRST_WIN_CRACKS[tier - 1] ?? 300, tier)], coinBonus: 0, trophy: false };
  }
  const coinBonus = RANK_COIN_PERCENT / 100;
  if (rank === 2) return { rewards: [{ kind: 'gems', amount: 40 + 10 * tier }], coinBonus, trophy: false };
  return { rewards: [{ kind: 'keys', amount: 5 }], coinBonus, trophy: true };
}

// ---------- The order of the spots ----------
/** Two spots of a pair are at least this far apart, so two fingers fit. */
export const PAIR_GAP = 0.3;

/** Seconds from the first ring to the last one closing when nothing is tapped. */
export function fightLength(tier: number, rank: TitanRank = 1): number {
  let time = 0;
  for (const phase of [0, 1, 2] as const) {
    const groups = PHASE_SPOTS[phase] / PHASE_GROUP[phase];
    const pace = PHASE_PACE[phase];
    const between = GLOW_TIME[phase] + PAIR_DELAY * (PHASE_GROUP[phase] - 1);
    time += groups * (between * pace + closeTime(tier, phase, rank)) + (phase > 0 ? PHASE_REST : 0);
  }
  return time - GLOW_TIME[0];
}

// ---------- The Titans ----------
/**
 * The weak spots are modelled into each Titan's picture at exactly these points, so they never change:
 * inside the ellipse round (0.5, 0.52) with radii 0.34 and 0.36, and at least 0.2 apart.
 */
export const TITANS: readonly TitanDef[] = [
  {
    tier: 1, id: 'pebble', name: 'The River Warden',
    blurb: 'A boulder the river has polished for ten thousand years.',
    // the bends of a river
    anchors: [[0.7, 0.25], [0.47, 0.2], [0.26, 0.34], [0.48, 0.5], [0.74, 0.62], [0.55, 0.8], [0.31, 0.78]],
  },
  {
    tier: 2, id: 'basalt', name: 'The Basalt Colossus',
    blurb: 'Six pillars of black stone lean on one glowing core.',
    // the corners of a basalt column and its core
    anchors: [[0.5, 0.52], [0.81, 0.52], [0.66, 0.79], [0.34, 0.79], [0.19, 0.52], [0.34, 0.25], [0.66, 0.25]],
  },
  {
    tier: 3, id: 'sandstone', name: 'The Canyon Sphinx Stone',
    blurb: 'It has watched the canyon since the first sunrise.',
    // a pyramid standing on its own point
    anchors: [[0.5, 0.19], [0.35, 0.38], [0.65, 0.38], [0.2, 0.61], [0.5, 0.56], [0.8, 0.61], [0.5, 0.84]],
  },
  {
    tier: 4, id: 'amethyst', name: 'The Grotto Heart',
    blurb: 'Stand close and you can hear the whole grotto beat.',
    // a heart: two lobes, the notch, the sides, the foot
    anchors: [[0.34, 0.26], [0.66, 0.26], [0.5, 0.42], [0.21, 0.47], [0.79, 0.47], [0.38, 0.75], [0.62, 0.75]],
  },
  {
    tier: 5, id: 'frost', name: 'The Glacier King',
    blurb: 'Blue ice has guarded its crystals since the last long winter.',
    // a row of icicles
    anchors: [[0.19, 0.42], [0.29, 0.72], [0.39, 0.37], [0.5, 0.77], [0.61, 0.37], [0.71, 0.72], [0.81, 0.42]],
  },
  {
    tier: 6, id: 'magma', name: 'The Rift Furnace',
    blurb: 'Fire breathes through every crack in its shell.',
    // a jagged rift with a vent on either side
    anchors: [[0.42, 0.2], [0.56, 0.36], [0.43, 0.53], [0.57, 0.69], [0.43, 0.85], [0.77, 0.52], [0.24, 0.68]],
  },
  {
    tier: 7, id: 'royal', name: 'The Crowned Vault',
    blurb: 'Gold bands hold it shut and a crown marks the way in.',
    // a crown over a keyhole
    anchors: [[0.2, 0.46], [0.3, 0.27], [0.5, 0.19], [0.7, 0.27], [0.8, 0.46], [0.5, 0.5], [0.5, 0.75]],
  },
  {
    tier: 8, id: 'meteor', name: 'The Fallen Star',
    blurb: 'It fell from the sky and it is still warm inside.',
    // a spiral out from the middle
    anchors: [[0.48, 0.5], [0.29, 0.39], [0.48, 0.27], [0.69, 0.36], [0.75, 0.59], [0.62, 0.78], [0.39, 0.82]],
  },
];

/** Undefined for a place that has no Titan. */
export const titanFor = (tier: number): TitanDef | undefined => TITANS.find((t) => t.tier === tier);
