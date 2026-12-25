/**
 * High fives: after a great hit the main buddy jumps with a hand up. Meeting it is worth one extra chip,
 * and every tenth pays gems. Missing it costs nothing, and whoever ignores him earns exactly what he
 * earned before there were any.
 */
import type { HitGrade } from '../shared/types';

/** Seconds from the blow until his hand is up: the blow itself comes first. */
export const FIVE_WAIT = 0.22;
/** Seconds the hand stays up. */
export const FIVE_TIME = 1.2;
/** A tap this late still counts: the picture and the clock can be a frame apart. */
const LATE = 0.2;
/** He asks at most once in this many cracks. */
export const FIVE_EVERY = 4;
/** High fives to one turn of the friendship meter, and the gems a full one pays. */
export const FRIEND_STEPS = 10;
export const FRIEND_GEMS = 2;
/** Chips that may wait for a rock with room for them. */
export const GIFT_MAX = 2;

export interface HighFives {
  /** The last blow of a rock landed. `crack` counts the rocks opened before it. True: up goes the hand. */
  blow(grade: HitGrade, crack: number): boolean;
  update(dt: number): void;
  /** He was tapped. True when his hand was up; it comes down either way. */
  claim(): boolean;
  reset(): void;
}

export function createFives(): HighFives {
  let left = 0;
  let last = -FIVE_EVERY;
  return {
    blow(grade, crack) {
      if (grade !== 'PERFECT' && grade !== 'JACKPOT') return false;
      if (crack - last < FIVE_EVERY && crack >= last) return false;
      last = crack;
      left = FIVE_WAIT + FIVE_TIME + LATE;
      return true;
    },
    update(dt) {
      if (left > 0) left -= dt;
    },
    claim() {
      const up = left > 0;
      left = 0;
      return up;
    },
    reset() {
      left = 0;
      last = -FIVE_EVERY;
    },
  };
}
