/** The streak ladder: prizes on the way up, and what a Good hit costs. */
import type { Reward } from '../shared/types';

interface Step {
  at: number;
  /** Shown on the badge while it is the next one ahead. */
  label: string;
  rewards: Reward[];
  /** Kept with the next rock instead of paid out. */
  promise?: StreakPromise;
}

/** What a step may promise about the next rock. */
export type StreakPromise = 'rare' | 'golden';

const LADDER: readonly Step[] = [
  { at: 5, label: '2 gems', rewards: [{ kind: 'gems', amount: 2 }] },
  { at: 10, label: '1 key', rewards: [{ kind: 'keys', amount: 1 }] },
  { at: 15, label: 'Sure Rare', rewards: [], promise: 'rare' },
  { at: 20, label: 'Chest', rewards: [{ kind: 'chest', amount: 1 }] },
  { at: 30, label: '2 keys', rewards: [{ kind: 'keys', amount: 2 }] },
  { at: 50, label: 'Golden', rewards: [], promise: 'golden' },
];

/** Streak lengths that pay a prize, in order. */
export const STREAK_STEPS: readonly number[] = LADDER.map((s) => s.at);

/** How many steps a streak of this length has reached. */
export function stepAt(streak: number): number {
  let n = 0;
  while (n < STREAK_STEPS.length && streak >= STREAK_STEPS[n]!) n++;
  return n;
}

export const stepRewards = (step: number): Reward[] => (LADDER[step - 1]?.rewards ?? []).map((r) => ({ ...r }));

export const stepPromise = (step: number): StreakPromise | null => LADDER[step - 1]?.promise ?? null;

/** What is left of a streak after a Good hit: the step below it. 0 ends it. */
export function afterGood(streak: number): number {
  let left = 0;
  for (const at of STREAK_STEPS) if (at < streak) left = at;
  return left;
}

const AHEAD = LADDER.map(({ at, label }) => ({ at, label }));

/** The next prize ahead, or null when there is none. */
export const streakNext = (streak: number): { at: number; label: string } | null => AHEAD[stepAt(streak)] ?? null;
