import { MAX_TIER } from '../data/catalog';
import { LATE_TITANS_FROM, RANKS, wakeAt, WAKES_EARLY } from './data';
import type { TitanRank, TitanSave } from './types';

/** How a rank of a Titan is written in `woken`. */
export const titanCode = (tier: number, rank: TitanRank): number => tier * 10 + rank;

/** Cracks still missing for a rank, whether or not the one before it is beaten. */
export const toWake = (save: TitanSave, tier: number, rank: TitanRank, cracks: number): number =>
  save.kept.includes(titanCode(tier, rank)) ? 0 : Math.max(0, wakeAt(tier)[rank - 1]! - cracks);

export type StarKind = 'win' | 'flames' | 'clean';
const STAR_AT: Record<StarKind, number> = { win: 0, flames: 1, clean: 2 };
/** The bit of one star in `stars[tier - 1]`: won, three flames left, clean break, for each stage. */
export const starBit = (stage: TitanRank, kind: StarKind): number => 1 << ((stage - 1) * 3 + STAR_AT[kind]);
const ALL_STARS = 0b111_111_111;
export const starCount = (bits: number): number => {
  let n = 0;
  for (let b = bits & ALL_STARS; b; b &= b - 1) n++;
  return n;
};
/** Where a stage of a Titan is counted in `losses`. */
export const lossAt = (tier: number, stage: TitanRank): number => (tier - 1) * 3 + stage - 1;

const isCode = (v: unknown): v is number => {
  if (!Number.isInteger(v)) return false;
  const tier = Math.floor((v as number) / 10);
  const rank = (v as number) % 10;
  return tier >= 1 && tier <= MAX_TIER && rank >= 1 && rank <= 3;
};

const zeros = (): number[] => Array.from({ length: MAX_TIER }, () => 0);

export const defaultTitan = (): TitanSave => ({
  medals: zeros(), best: zeros(), attempts: zeros(), woken: [],
  stars: zeros(), losses: Array.from({ length: MAX_TIER * 3 }, () => 0),
  starChest: 0, restlessDay: '', restlessTier: 0, restlessPaid: 0, replays: 0,
  times: Array.from({ length: MAX_TIER * 3 }, () => 0),
  kept: [],
});

const whole = (v: unknown, max: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0;

/** An hour, in tenths of a second: no duel lasts that long. */
const LONGEST = 36_000;
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v));

/** What the late Titans had awake while they still woke as early as the others. */
function awakeBefore(tierCracks: unknown): number[] {
  if (!Array.isArray(tierCracks)) return [];
  return (tierCracks as unknown[]).slice(0, MAX_TIER).flatMap((cracks, i) => {
    const tier = i + 1;
    return tier < LATE_TITANS_FROM ? [] : RANKS
      .filter((rank) => wakeAt(tier)[rank - 1]! > WAKES_EARLY[rank - 1]! && whole(cracks, 1e9) >= WAKES_EARLY[rank - 1]!)
      .map((rank) => titanCode(tier, rank));
  });
}

/**
 * Anything at all becomes a valid section; places added since the save was written start at nothing. `tierCracks` is
 * the save's own list: a section without `kept` is from before that, and keeps what those cracks had woken.
 */
export function sanitizeTitan(raw: unknown, tierCracks?: unknown): TitanSave {
  const base = defaultTitan();
  if (typeof raw !== 'object' || raw === null) return { ...base, kept: awakeBefore(tierCracks) };
  const r = raw as Record<string, unknown>;
  const fill = (v: unknown, max: number, like = base.medals): number[] => {
    const list = Array.isArray(v) ? (v as unknown[]) : [];
    return like.map((_, i) => whole(list[i], max));
  };
  const woken = Array.isArray(r.woken) ? (r.woken as unknown[]) : [];
  const day = isDay(r.restlessDay) ? r.restlessDay : '';
  return {
    medals: fill(r.medals, 3),
    best: fill(r.best, 1e9),
    attempts: fill(r.attempts, 1e9),
    woken: [...new Set(woken)].filter(isCode),
    stars: fill(r.stars, ALL_STARS),
    losses: fill(r.losses, 99, base.losses),
    starChest: whole(r.starChest, 1),
    restlessDay: day,
    restlessTier: day ? whole(r.restlessTier, MAX_TIER) : 0,
    restlessPaid: day ? whole(r.restlessPaid, 1) : 0,
    replays: day ? whole(r.replays, 99) : 0,
    times: fill(r.times, LONGEST, base.times),
    kept: Array.isArray(r.kept) ? [...new Set(r.kept as unknown[])].filter(isCode) : awakeBefore(tierCracks),
  };
}

type Today = Pick<TitanSave, 'restlessDay' | 'restlessTier' | 'restlessPaid' | 'replays'>;
/** The later day counts; of one day, whatever either copy was paid is paid. */
function mergeToday(a: TitanSave, b: TitanSave): Today {
  const same = a.restlessDay === b.restlessDay;
  const late = b.restlessDay > a.restlessDay ? b : a;
  return {
    restlessDay: late.restlessDay,
    restlessTier: late.restlessTier || (same ? b.restlessTier : 0),
    restlessPaid: same ? Math.max(a.restlessPaid, b.restlessPaid) : late.restlessPaid,
    replays: same ? Math.max(a.replays, b.replays) : late.replays,
  };
}

/** Two copies of one game joined: the higher of each number, the better of each time, every star and notice either has. */
export function mergeTitan(a: TitanSave, b: TitanSave): TitanSave {
  const higher = (x: number[], y: number[]): number[] =>
    Array.from({ length: Math.max(x.length, y.length) }, (_, i) => Math.max(x[i] ?? 0, y[i] ?? 0));
  const medals = higher(a.medals, b.medals);
  const quicker = (x: number, y: number): number => (x && y ? Math.min(x, y) : x || y);
  return {
    medals,
    best: higher(a.best, b.best),
    attempts: higher(a.attempts, b.attempts),
    woken: [...new Set([...a.woken, ...b.woken])],
    stars: medals.map((_, i) => (a.stars[i] ?? 0) | (b.stars[i] ?? 0)),
    // A stage only one copy has beaten is no longer being lost, whatever the other remembers.
    losses: higher(a.losses, b.losses).map((n, i) => {
      const tier = Math.floor(i / 3);
      const beaten = (s: TitanSave): boolean => (s.medals[tier] ?? 0) > i % 3;
      if (beaten(a) === beaten(b)) return n;
      return (beaten(a) ? a.losses[i] : b.losses[i]) ?? 0;
    }),
    starChest: Math.max(a.starChest, b.starChest),
    ...mergeToday(a, b),
    times: Array.from({ length: Math.max(a.times.length, b.times.length) }, (_, i) => quicker(a.times[i] ?? 0, b.times[i] ?? 0)),
    kept: [...new Set([...a.kept, ...b.kept])],
  };
}
