/**
 * The later prizes of the level road. They are paid apart from the ordinary ones of the same level, so a
 * player who is long past a stop finds its prize still waiting. A thing that is not in the game yet pays
 * something else now, and is handed over free on the first load that knows it. Pure rules on the save section.
 */

import type { Reward } from '../shared/types';

export type RoadThing = 'egg' | 'skin' | 'bench' | 'forge' | 'entrance';
export interface RoadStop {
  level: number;
  what: RoadThing;
  name: string;
  skin?: string;
  /** 'bench': its place in ERAS. */
  era?: number;
  epic?: boolean;
  /** Chests on top. */
  chests?: number;
}

export const ROAD_STOPS: readonly RoadStop[] = [
  { level: 42, what: 'egg', name: 'A new egg' },
  { level: 44, what: 'skin', name: 'Pocket Jungle', skin: 'terrarium' },
  { level: 47, what: 'bench', name: 'Your seventh bench', era: 6 },
  { level: 50, what: 'forge', name: 'A forge step', chests: 1 },
  { level: 53, what: 'skin', name: 'Reef Crown', skin: 'coralcrown' },
  { level: 55, what: 'egg', name: 'An Epic egg', epic: true },
  { level: 57, what: 'bench', name: 'Your eighth bench', era: 7 },
  { level: 60, what: 'entrance', name: 'Your own title entrance' },
];
/** Paid for a stop whose thing is still to come, or a skin that is owned already. */
export const LATE_GEMS = 500;

/** Past the last level each Mastery Star is one more: every fifth pays a chest, every tenth more. */
export const PAST_CHEST_EVERY = 5;
export const PAST_BIG_EVERY = 10;
const MAX_PAST = 1_000;

/**
 * A prize another copy of this save has collected: its key (or with 'step-' its forge step) came over with that copy,
 * so claiming it here pays the rest. A level of the road, a shelf, a level of a pass season, a day's gift.
 */
export type ClaimMark = `${'road' | 'step' | 'shelf'}-${number}` | `pass-${number}-${number}` | `day-${string}`;
const MARK = /^((road|step|shelf)-\d{1,3}|pass-\d{1,5}-\d{1,3}|day-\d{4}-\d\d-\d\d)$/;
const MAX_MARKS = 400;

export interface RoadExtraSave {
  /** Stops that have been collected. */
  paid: number[];
  /** Those of them whose thing was not there: paid something else, the thing follows. */
  late: number[];
  /** Late things handed over since. */
  given: number[];
  /** Mastery Stars that have been looked at for a prize. */
  past: number;
  /** Only in a save that was joined with another copy. */
  elsewhere?: ClaimMark[];
}
export interface RoadExtraView extends RoadStop {
  paid: boolean;
  /** The thing is in the game, so it is what the stop pays. */
  ready: boolean;
}

export const blankRoadExtra = (): RoadExtraSave => ({ paid: [], late: [], given: [], past: 0 });

const LEVELS = ROAD_STOPS.map((s) => s.level);
const levels = (raw: unknown, within: readonly number[] = LEVELS): number[] =>
  (Array.isArray(raw) ? within.filter((l) => (raw as unknown[]).includes(l)) : []);

/** Anything at all becomes a valid section; a save from before has collected none. */
export function sanitiseRoadExtra(raw: unknown): RoadExtraSave {
  if (typeof raw !== 'object' || raw === null) return blankRoadExtra();
  const r = raw as Record<string, unknown>;
  const paid = levels(r.paid);
  const late = levels(r.late, paid);
  const past = typeof r.past === 'number' && Number.isFinite(r.past) ? Math.min(MAX_PAST, Math.max(0, Math.floor(r.past))) : 0;
  const marks = (Array.isArray(r.elsewhere) ? [...new Set(r.elsewhere as unknown[])] : [])
    .filter((m): m is ClaimMark => typeof m === 'string' && MARK.test(m)).slice(-MAX_MARKS);
  return { paid, late, given: levels(r.given, late), past, ...(marks.length ? { elsewhere: marks } : {}) };
}

/** Two copies of one player's road, `a` the one being played: what either has collected is collected. */
export function mergeRoadExtra(a: RoadExtraSave, b: RoadExtraSave): RoadExtraSave {
  const either = (key: 'paid' | 'late' | 'given'): number[] => LEVELS.filter((l) => a[key].includes(l) || b[key].includes(l));
  // Paid late on one device and with the thing itself on the other: nothing is owed.
  const real = LEVELS.filter((l) => [a, b].some((s) => s.paid.includes(l) && !s.late.includes(l)));
  const late = either('late');
  return {
    paid: either('paid'), late, given: late.filter((l) => real.includes(l) || either('given').includes(l)), past: Math.max(a.past, b.past),
    ...(a.elsewhere ? { elsewhere: a.elsewhere } : {}),
  };
}

export const stopAt = (level: number): RoadStop | undefined => ROAD_STOPS.find((s) => s.level === level);
export const roadStops = (save: RoadExtraSave, ready: (stop: RoadStop) => boolean): RoadExtraView[] =>
  ROAD_STOPS.map((s) => ({ ...s, paid: save.paid.includes(s.level), ready: ready(s) }));

/** What a stop pays, as rewards to show: the thing itself, or what is paid until it comes. */
export function stopRewards(stop: RoadStop, ready: boolean): Reward[] {
  const chests: Reward[] = stop.chests ? [{ kind: 'chest', amount: stop.chests }] : [];
  if (!ready) return [...chests, { kind: 'gems', amount: LATE_GEMS, follows: stop.name }];
  switch (stop.what) {
    case 'egg': return [...chests, { kind: 'egg', amount: 1, ...(stop.epic ? { epic: true } : {}) }];
    case 'skin': return [...chests, { kind: 'skin', amount: 1, skin: stop.skin }];
    case 'bench': return [...chests, { kind: 'workshop', amount: 1, era: stop.era }];
    case 'forge': return [...chests, { kind: 'forge', amount: 1 }];
    // the hall's doors opened as the level was reached (ui/scenes/level.ts): what is collected here is its purse
    case 'entrance': return [...chests, { kind: 'gems', amount: LATE_GEMS }];
    default: return chests;
  }
}

/** Stops reached and not collected. */
export const stopsDue = (save: RoadExtraSave, level: number): number[] => LEVELS.filter((l) => l <= level && !save.paid.includes(l));
/** Things still owed for a stop that paid something else. */
export const stopsLate = (save: RoadExtraSave): RoadStop[] =>
  ROAD_STOPS.filter((s) => save.late.includes(s.level) && !save.given.includes(s.level));

/** The prizes of the Mastery Stars not looked at yet, marked as paid. */
export function payPast(save: RoadExtraSave, stars: number): { chests: number; big: number } {
  const to = Math.min(MAX_PAST, stars);
  const from = Math.min(save.past, to);
  save.past = Math.max(save.past, to);
  const steps = (every: number): number => Math.floor(to / every) - Math.floor(from / every);
  return { chests: steps(PAST_CHEST_EVERY), big: steps(PAST_BIG_EVERY) };
}
