/**
 * What makes one find differ from the next: the rock's look, the crystal's size and quality, the
 * rarity jump and how long the find is shown.
 */
import type { CrackResult, CrystalDef, FindQuality, HitGrade, Rarity, RockLook } from '../shared/types';
import { FEVER_SPLIT_TIME, SPLIT_TIME } from './balance';

/** Fixed by the seed, so a rock keeps its look through a reload or a redraw. */
export function rollLook(_seed: number, _tier: number): RockLook {
  return { mirror: false, tilt: 0, scale: 1, hue: 0, breakStyle: 'halves' };
}

export function rollFind(_rng: () => number, _crystal: CrystalDef, _grade: HitGrade): { size: number; quality: FindQuality } {
  return { size: 100, quality: 1 };
}

/** What a find of this quality pays on top. */
export function findMult(_quality: FindQuality): number {
  return 1;
}

/** The lower rarity the shell shows for a rock that will jump, or null when it shows the truth. */
export function disguise(_rng: () => number, _rarity: Rarity): Rarity | null {
  return null;
}

/** Seconds from the final impact to the next rock. */
export function showTime(_result: Omit<CrackResult, 'showTime'>, fever: boolean): number {
  return fever ? FEVER_SPLIT_TIME : SPLIT_TIME;
}
