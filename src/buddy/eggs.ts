/**
 * Eggs: when one is laid, who is inside, how it warms and what comes out. Pure rules on the save section,
 * which they change in place. What an egg holds is worked out from the seed and the egg's number as it is
 * laid, and saved, so a reload changes nothing. Odds are shown to the player from the tables here.
 */
import { addMastery, MASTERY_AT } from './mastery';
import { BUDDIES, getBuddy, HATCHABLE, type BuddyDef, type BuddyId, type BuddyRarity, type FeatId } from './roster';
import { EGG_EVERY, EGG_LINE, EGG_ROCKS, FIRST_EGG_ROCKS, type BuddiesSave, type Egg, type EggKind } from './save';
import type { SaveState } from '../shared/types';
import { TITANS } from '../titan/data';
import { radiantRows } from '../game/radiant';

type EggRarity = 'COMMON' | 'RARE' | 'EPIC';
const RARITIES: readonly EggRarity[] = ['COMMON', 'RARE', 'EPIC'];

export const EGG_ODDS: Readonly<Record<'workshop' | 'place', Readonly<Record<EggRarity, number>>>> = {
  workshop: { COMMON: 0.55, RARE: 0.32, EPIC: 0.13 },
  place: { COMMON: 0, RARE: 0.65, EPIC: 0.35 },
};
/** After this many eggs without an Epic one the next is Epic. */
export const EPIC_SURE_AFTER = 7;
/** What a workshop egg is worth when the line is full. */
export const FULL_LINE_GEMS = 40;
/** What a second copy of a buddy teaches the first. */
export const REPEAT_MASTERY = 200;
/** Cracks in the shell show at 20, 40 and 55 of 60 rocks. */
export const CRACK_AT = [20 / 60, 40 / 60, 55 / 60] as const;

export interface EggContext {
  /** Buddies with a picture module (`castIds()`, and the five old ones): only they can be in an egg. */
  available: ReadonlySet<BuddyId>;
  /** Used once in a save's life, to choose its seed. */
  rand: () => number;
}

/** A number in [0, 1) that belongs to this save, this egg and this question. */
function roll(seed: number, n: number, question: number): number {
  let a = (seed ^ Math.imul(n, 0x9e3779b1) ^ Math.imul(question, 0x85ebca6b)) >>> 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Those of this rarity still missing, not counting any that already waits in an egg. */
const missing = (save: BuddiesSave, pool: readonly BuddyDef[]): BuddyDef[] =>
  pool.filter((b) => !save.owned[b.id] && !save.eggs.some((e) => e.holds === b.id));

const poolOf = (rarity: BuddyRarity, available: ReadonlySet<BuddyId>): BuddyDef[] =>
  HATCHABLE.filter((b) => b.rarity === rarity && available.has(b.id));

/** Decides who is in egg `n`; null while nobody has a picture. */
function pick(save: BuddiesSave, n: number, kind: 'workshop' | 'place', epic: boolean, ctx: EggContext): BuddyId | null {
  const odds = EGG_ODDS[kind];
  // A rarity nobody can come from yet is left out, and the others share its part.
  const open = RARITIES.filter((r) => poolOf(r, ctx.available).length > 0);
  let sorts = epic && open.includes('EPIC') ? (['EPIC'] as EggRarity[]) : open.filter((r) => odds[r] > 0);
  if (sorts.length === 0) sorts = open;
  let left = roll(save.seed, n, 1) * sorts.reduce((sum, r) => sum + (odds[r] || 1e-9), 0);
  let rarity = sorts[sorts.length - 1];
  for (const r of sorts) {
    left -= odds[r] || 1e-9;
    if (left < 0) {
      rarity = r;
      break;
    }
  }
  if (!rarity) return null;
  const pool = poolOf(rarity, ctx.available);
  const fresh = missing(save, pool);
  // Once a rarity is complete a repeat helps somebody who can still grow, if there is one.
  const growing = pool.filter((b) => (save.owned[b.id]?.rocks ?? 0) < MASTERY_AT[4]);
  const from = fresh.length > 0 ? fresh : growing.length > 0 ? growing : pool;
  return from[Math.floor(roll(save.seed, n, 2) * from.length)]!.id;
}

function chooseSeed(save: BuddiesSave, ctx: EggContext): void {
  if (save.seed === 0) save.seed = 1 + Math.floor(ctx.rand() * 0xfffffffe);
}

const countEpic = (save: BuddiesSave, id: BuddyId): void => {
  save.sinceEpic = getBuddy(id).rarity === 'EPIC' ? 0 : save.sinceEpic + 1;
};

export interface EggOrder {
  kind: 'workshop' | 'place';
  /** The deed it is for ('shelf-3', 'chapter-3', 'titan-5', 'road-42'): each lays only once. Workshop eggs need none. */
  from?: string;
  /** Epic for sure. */
  epic?: boolean;
}

function lay(save: BuddiesSave, kind: EggKind, holds: BuddyId, need: number, from?: string): Egg {
  const egg: Egg = { n: ++save.laid, kind, holds, rocks: 0, need, ...(from ? { from } : {}) };
  save.eggs.push(egg);
  return egg;
}

/**
 * Lays an egg. Null when its deed was already paid, or nobody has a picture yet (ask again later: nothing
 * was used up). A workshop egg that finds the line full is `FULL_LINE_GEMS` instead; see `warmEggs`.
 */
export function layEgg(save: BuddiesSave, order: EggOrder, ctx: EggContext): Egg | null {
  if (order.from && save.given.includes(order.from)) return null;
  chooseSeed(save, ctx);
  const holds = pick(save, save.laid + 1, order.kind, !!order.epic || save.sinceEpic >= EPIC_SURE_AFTER, ctx);
  if (!holds) return null;
  countEpic(save, holds);
  if (order.from) save.given.push(order.from);
  save.firstDone = true;
  return lay(save, order.kind, holds, EGG_ROCKS, order.from);
}

/** The first egg of a new game: Pip is in it, and it is quick. Null for whoever has had it. */
export function layFirstEgg(save: BuddiesSave, ctx: EggContext): Egg | null {
  if (save.firstDone) return null;
  chooseSeed(save, ctx);
  save.firstDone = true;
  save.given.push('first');
  save.sinceEpic++;
  return lay(save, 'workshop', 'pip', FIRST_EGG_ROCKS, 'first');
}

/** The egg of a feat, once. Null when it was laid before, or its buddy has no picture yet. */
export function layFeatEgg(save: BuddiesSave, feat: FeatId, ctx: EggContext): Egg | null {
  const buddy = BUDDIES.find((b) => b.feat === feat);
  if (!buddy || save.feats.includes(feat) || !ctx.available.has(buddy.id)) return null;
  save.feats.push(feat);
  chooseSeed(save, ctx);
  return lay(save, 'feat', buddy.id, EGG_ROCKS, feat);
}

/** Gives an old save's welcome egg its buddy, now that the pictures are known. Call after every load. */
export function settleEggs(save: BuddiesSave, ctx: EggContext): void {
  for (const egg of save.eggs) {
    if (egg.holds || egg.kind === 'feat') continue;
    chooseSeed(save, ctx);
    egg.holds = pick(save, egg.n, egg.kind, save.sinceEpic >= EPIC_SURE_AFTER, ctx);
    if (egg.holds) countEpic(save, egg.holds);
  }
}

export const isReady = (egg: Egg): boolean => egg.rocks >= egg.need;
export const eggShare = (egg: Egg): number => Math.min(1, egg.rocks / egg.need);
/** How many cracks its shell shows, 0 to 3. */
export const eggCracks = (egg: Egg): number => CRACK_AT.filter((at) => egg.rocks >= Math.round(at * egg.need)).length;
/** The colour of its shell; null for an egg nobody has settled yet. */
export const eggRarity = (egg: Egg): BuddyRarity | null => (egg.holds ? getBuddy(egg.holds).rarity : null);
/** The egg in the nest: a ready one first, else the one that is warming. */
export const nestEgg = (save: BuddiesSave): Egg | null => save.eggs.find(isReady) ?? save.eggs[0] ?? null;
/** Rocks until the meter lays its next egg. */
export const rocksToEgg = (save: BuddiesSave): number => Math.max(0, EGG_EVERY - save.meter);

export interface EggNews {
  /** The meter was full. */
  laid: Egg | null;
  /** Gems instead, because the line was. */
  gems: number;
  /** An egg whose shell cracked further, and one that is now ready. */
  cracked: Egg | null;
  ready: Egg | null;
}

/**
 * The player opened a rock: the first egg that is not ready yet warms by one, and the meter moves on. An
 * egg that is ready never holds up the ones behind it. Returns null when there is nothing to tell.
 */
export function warmEggs(save: BuddiesSave, ctx: EggContext): EggNews | null {
  let news: EggNews | null = null;
  const egg = save.eggs.find((e) => !isReady(e));
  if (egg) {
    const before = eggCracks(egg);
    egg.rocks++;
    if (isReady(egg)) news = { laid: null, gems: 0, cracked: null, ready: egg };
    else if (eggCracks(egg) > before) news = { laid: null, gems: 0, cracked: egg, ready: null };
  }
  save.meter = Math.min(EGG_EVERY, save.meter + 1);
  if (save.meter < EGG_EVERY) return news;
  const full = save.eggs.length >= EGG_LINE;
  const laid = full ? null : layEgg(save, { kind: 'workshop' }, ctx);
  if (!full && !laid) return news; // nobody has a picture: the full meter waits
  save.meter = 0;
  return { cracked: null, ready: null, ...news, laid, gems: full ? FULL_LINE_GEMS : 0 };
}

export interface HatchResult {
  id: BuddyId;
  kind: EggKind;
  /** A copy of a friend: it taught him `mastery`. */
  repeat: boolean;
  mastery: number;
  /** The mastery step he reached by it, or null. */
  step: number | null;
}

/** Opens the first egg that is ready. */
export function hatchEgg(save: BuddiesSave, ctx: EggContext): HatchResult | null {
  const at = save.eggs.findIndex(isReady);
  const egg = save.eggs[at];
  if (!egg) return null;
  if (!egg.holds) settleEggs(save, ctx);
  let id = egg.holds;
  if (!id) return null;
  save.eggs.splice(at, 1);
  // Two merged devices can hold the same buddy in two eggs: the promise of no repeats still counts.
  if (egg.kind !== 'feat' && save.owned[id]) id = missing(save, poolOf(getBuddy(id).rarity, ctx.available))[0]?.id ?? id;
  if (save.owned[id]) return { id, kind: egg.kind, repeat: true, mastery: REPEAT_MASTERY, step: addMastery(save, id, REPEAT_MASTERY) };
  save.owned[id] = { rocks: 0, seen: false };
  save.lead ??= id;
  return { id, kind: egg.kind, repeat: false, mastery: 0, step: null };
}

const FURNACE_PLACE = 6;

/** What each feat asks for, and how the player says it. */
export const FEATS: Readonly<Record<FeatId, { line: string; need: number }>> = {
  furnace: { line: `Beat ${TITANS.find((t) => t.tier === FURNACE_PLACE)!.name.replace(/^The /, 'the ')}`, need: 1 },
  deep15: { line: 'Reach floor 15 in the Deep Dig', need: 15 },
  prism3: { line: 'Fill three Radiant rows', need: 3 },
  titans3: { line: 'Beat every Titan at stage 3', need: TITANS.length },
};

export function featProgress(state: SaveState, feat: FeatId): { have: number; need: number; done: boolean } {
  const { need } = FEATS[feat];
  const medal = (tier: number): number => state.titan.medals[tier - 1] ?? 0;
  const have = Math.min(need, {
    furnace: () => (medal(FURNACE_PLACE) >= 1 ? 1 : 0),
    deep15: () => state.dig.bestFloor,
    prism3: () => radiantRows(state),
    titans3: () => TITANS.filter((t) => medal(t.tier) >= 3).length,
  }[feat]());
  return { have, need, done: have >= need };
}
