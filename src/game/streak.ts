/** The streak ladder: prizes on the way up, and what a Good hit costs. */
import type { Reward } from '../shared/types';

/** Streak lengths that pay a prize, in order. */
export const STREAK_STEPS: readonly number[] = [];

/** How many steps a streak of this length has reached. */
export function stepAt(streak: number): number {
  let n = 0;
  while (n < STREAK_STEPS.length && streak >= STREAK_STEPS[n]!) n++;
  return n;
}

export function stepRewards(_step: number): Reward[] {
  return [];
}

/** What is left of a streak after a Good hit. 0 ends it. */
export function afterGood(_streak: number): number {
  return 0;
}

/** The next prize ahead, or null when there is none. */
export function streakNext(_streak: number): { at: number; label: string } | null {
  return null;
}
