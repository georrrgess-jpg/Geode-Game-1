/**
 * Duplicates level a skin up. The stars are read off the copies owned, so old saves have theirs at
 * once and nothing new is saved. Looks only: no star changes a hit, a price or a chance.
 */
export const STAR_COPIES = [2, 3, 5, 8] as const;
export const MAX_STARS = STAR_COPIES.length;

/** What each star adds, in the player's words. */
export const STAR_LOOK = [
  'a brighter swing trail', 'a larger impact burst', 'a shimmer on the head', 'a golden rim and name plate',
] as const;

export function starsOf(copies: number): number {
  let n = 0;
  while (n < MAX_STARS && copies >= STAR_COPIES[n]!) n++;
  return n;
}

/** Copies still missing for the next star; 0 once all four shine. */
export const toNextStar = (copies: number): number => {
  const next = STAR_COPIES[starsOf(copies)];
  return next === undefined ? 0 : next - copies;
};

/** One line on where a skin stands. */
export function starLine(copies: number): string {
  const left = toNextStar(copies);
  if (!left) return 'All four stars earned';
  return `${left} more ${left === 1 ? 'copy' : 'copies'} for star ${starsOf(copies) + 1}`;
}
