/**
 * Records: the best time over each stage of each Titan, with a bronze, silver or gold mark. They pay nothing, so they
 * can be chased for ever. How long a duel lasts says little about how well it went, as a Perfect even holds him open
 * for longer; so every Perfect takes a second off the clock, and every hit taken adds five.
 */
import { TITANS } from './data';
import { ENTRANCE } from './duel';
import { lossAt } from './save';
import type { TitanRank } from './types';

export const PERFECT_OFF = 1;
export const HIT_ON = 5;
/** 0: a time, but no mark. */
export type Mark = 0 | 1 | 2 | 3;
export const MARK_NAMES = ['', 'Bronze', 'Silver', 'Gold'] as const;
/** One for each stage of each Titan. */
export const MARKS_ALL = TITANS.length * 3;

/**
 * Seconds for gold, silver and bronze at each stage. Measured with scripted players over sixty fights each: gold is what
 * one 60 ms late reaches nearly every time, silver one 90 ms late, bronze one 120 ms late (tests/records.test.ts).
 */
type Limits = readonly [gold: number, silver: number, bronze: number];
const LIMITS: readonly (readonly [Limits, Limits, Limits])[] = [
  [[51, 64, 79], [50, 62, 79], [56, 67, 84]],
  [[37, 43, 51], [45, 51, 59], [49, 55, 63]],
  [[46, 51, 59], [56, 61, 69], [56, 61, 69]],
  [[47, 57, 73], [61, 72, 85], [59, 69, 82]],
  [[47, 55, 69], [57, 69, 84], [46, 54, 68]],
  [[43, 51, 64], [48, 60, 75], [49, 62, 80]],
  [[49, 59, 75], [53, 63, 82], [48, 57, 74]],
  [[43, 52, 67], [50, 62, 77], [44, 62, 82]],
];

/** What the clock says of a duel, in tenths of a second. */
export const recordTime = (r: { time: number; perfect: number; hurt: number }): number =>
  Math.max(1, Math.round((r.time - ENTRANCE - r.perfect * PERFECT_OFF + r.hurt * HIT_ON) * 10));

/** The slowest time, in seconds, that still wins a mark. */
export const markLimit = (tier: number, stage: TitanRank, mark: 1 | 2 | 3): number => LIMITS[tier - 1]?.[stage - 1]?.[3 - mark] ?? 0;
/** `time` in tenths; 0 is none. */
export function markOf(tier: number, stage: TitanRank, time: number): Mark {
  if (time <= 0) return 0;
  for (const mark of [3, 2, 1] as const) if (time <= markLimit(tier, stage, mark) * 10) return mark;
  return 0;
}
export const timeOf = (times: readonly number[], tier: number, stage: TitanRank): number => times[lossAt(tier, stage)] ?? 0;

/** How many stages have at least this mark. */
export function marksWon(times: readonly number[], mark: 1 | 2 | 3): number {
  let n = 0;
  for (const { tier } of TITANS) for (const stage of [1, 2, 3] as const) if (markOf(tier, stage, timeOf(times, tier, stage)) >= mark) n++;
  return n;
}

/** 0:48.2 */
export function clockText(tenths: number): string {
  const seconds = Math.floor(tenths / 10);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}.${tenths % 10}`;
}
/** 0:48, for a limit. */
export const limitText = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
