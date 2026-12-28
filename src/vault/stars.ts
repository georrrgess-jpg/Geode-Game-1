/**
 * Duplicates level a skin up. The stars are read off the copies owned. Looks only: no star changes a
 * hit, a price or a chance. Rarer skins need fewer copies, as their copies take far longer to come.
 */
import { skinById } from './catalog';
import type { SkinRarity } from './types';

/** Copies for star 1, 2, 3 (and 4). */
export const STAR_COPIES: Readonly<Record<SkinRarity, readonly number[]>> = {
  COMMON: [2, 3, 5, 8],
  RARE: [2, 3, 5, 8],
  EPIC: [2, 3, 5, 8],
  LEGENDARY: [2, 3, 4, 6],
  CELESTIAL: [2, 3, 4, 5],
  PRIMORDIAL: [2, 3, 4],
};
/** What every skin needed before version 8: old saves keep the stars this gave them. */
const COPIES_BEFORE_V8 = [2, 3, 5, 8];
/** The most stars any skin has; maxStars() says it for one skin. */
export const MAX_STARS = 4;

/** What each star adds, in the player's words. */
export const STAR_LOOK = [
  'a brighter swing trail', 'a larger impact burst', 'a shimmer on the head', 'a golden rim and name plate',
] as const;

const stepsOf = (id: string): readonly number[] => STAR_COPIES[skinById(id)?.rarity ?? 'COMMON'];
const count = (steps: readonly number[], copies: number): number => {
  let n = 0;
  while (n < steps.length && copies >= steps[n]!) n++;
  return n;
};
export const starsBeforeV8 = (copies: number): number => count(COPIES_BEFORE_V8, copies);

let floor: () => Readonly<Record<string, number>> = () => ({});
/** The running engine says which stars a save already had (VaultSave.starFloor). */
export function setStarFloor(source: () => Readonly<Record<string, number>>): void {
  floor = source;
}

export const maxStars = (id: string): number => stepsOf(id).length;

/** Never fewer than the save already had. */
export const starsOf = (id: string, copies: number): number =>
  Math.min(maxStars(id), Math.max(count(stepsOf(id), copies), copies > 0 ? floor()[id] ?? 0 : 0));

/** Copies still missing for the next star; 0 once all of them shine. */
export function toNextStar(id: string, copies: number): number {
  const next = stepsOf(id)[starsOf(id, copies)];
  return next === undefined ? 0 : Math.max(1, next - copies);
}

const WORDS = ['no', 'one', 'two', 'three', 'four'];

/** One line on where a skin stands. */
export function starLine(id: string, copies: number): string {
  const left = toNextStar(id, copies);
  if (!left) return `All ${WORDS[maxStars(id)]} stars earned`;
  return `${left} more ${left === 1 ? 'copy' : 'copies'} for star ${starsOf(id, copies) + 1}`;
}
