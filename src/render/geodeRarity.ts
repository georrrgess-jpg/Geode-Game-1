/** The colour of each rarity's light. The shells themselves are rendered sprites. */
import type { Rarity } from '../shared/types';
import type { RGB } from './geodeUtil';

export interface Tone {
  body: string;
  pale: string;
  glow: RGB;
}

export const TONES: Record<Exclude<Rarity, 'COMMON'>, Tone> = {
  RARE: { body: '#1479F5', pale: '#A6E6FF', glow: [52, 164, 255] },
  EPIC: { body: '#9122EE', pale: '#F2B6FF', glow: [190, 72, 255] },
  MYTHIC: { body: '#FFB020', pale: '#FFF3B8', glow: [255, 186, 46] },
};

/** Prism hues used by everything mythic. */
export const PRISM: Array<[string, string]> = [
  ['#12C4E8', '#C8FBFF'], ['#F0409A', '#FFD0E8'], ['#FF9A12', '#FFF0B0'], ['#1FCB72', '#CCFFE0'], ['#8B4CF6', '#E6D4FF'],
];

export const RANK: Record<Rarity, number> = { COMMON: 0, RARE: 1, EPIC: 2, MYTHIC: 3 };
