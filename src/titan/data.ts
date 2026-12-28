/** The Titans and every number of their fights. The rules that use them are in duel.ts and model.ts. */
import { crackCoins } from '../data/rewards';
import type { Reward } from '../shared/types';
import type { TitanDef, TitanRank } from './types';

export type Phase = 0 | 1 | 2;

/** Cracks at a place that wake its Titan at rank I, II and III: its mastery stars 2, 3 and 4. */
export const TITAN_WAKE = [25, 100, 300] as const;
export const RANKS: readonly TitanRank[] = [1, 2, 3];

// ---------- Time ----------
/** The most display delay a tap may be excused for. */
export const MAX_TAP_LATE = 0.08;
/** A longer frame than this slows the fight down, so a hitch never lands a blow unseen. */
export const MAX_STEP = 0.1;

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

// ---------- The Titans ----------
export const TITANS: readonly TitanDef[] = [
  {
    tier: 1, id: 'pebble', name: 'The River Warden',
    blurb: 'A boulder the river has polished for ten thousand years.',
  },
  {
    tier: 2, id: 'basalt', name: 'The Basalt Colossus',
    blurb: 'Six pillars of black stone lean on one glowing core.',
  },
  {
    tier: 3, id: 'sandstone', name: 'The Canyon Sphinx Stone',
    blurb: 'It has watched the canyon since the first sunrise.',
  },
  {
    tier: 4, id: 'amethyst', name: 'The Grotto Heart',
    blurb: 'Stand close and you can hear the whole grotto beat.',
  },
  {
    tier: 5, id: 'frost', name: 'The Glacier King',
    blurb: 'Blue ice has guarded its crystals since the last long winter.',
  },
  {
    tier: 6, id: 'magma', name: 'The Rift Furnace',
    blurb: 'Fire breathes through every crack in its shell.',
  },
  {
    tier: 7, id: 'royal', name: 'The Crowned Vault',
    blurb: 'Gold bands hold it shut and a crown marks the way in.',
  },
  {
    tier: 8, id: 'meteor', name: 'The Fallen Star',
    blurb: 'It fell from the sky and it is still warm inside.',
  },
];

/** Undefined for a place that has no Titan. */
export const titanFor = (tier: number): TitanDef | undefined => TITANS.find((t) => t.tier === tier);
