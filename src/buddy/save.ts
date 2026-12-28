/**
 * The buddies' part of the save. Eggs that come from a deed (a feat, a full shelf, a chapter) leave their
 * name in `feats` or `given` for good, so neither a reload nor a second device can lay them twice.
 */
import { buddyCount } from '../game/balance';
import { BUDDIES, getBuddy, isBuddyId, OLD_FORMS, type BuddyId, type FeatId } from './roster';

export type EggKind = 'workshop' | 'place' | 'feat';
export interface Egg {
  /** Number of the egg, from 1: with the seed it decides what is inside. */
  n: number;
  kind: EggKind;
  /** Who is inside, fixed when the egg was laid. Null only until `settleEggs` has met the pictures. */
  holds: BuddyId | null;
  /** The player's rocks opened beside it, and how many it needs. */
  rocks: number;
  need: number;
  /** The deed that laid it: a feat's id, or a name from `given`. */
  from?: string;
}

export interface BuddiesSave {
  owned: Partial<Record<BuddyId, { rocks: number; seen: boolean }>>;
  lead: BuddyId | null;
  /** At most two, never the lead. For company only: just the lead's perk counts. */
  helpers: BuddyId[];
  /** Whose perk atlas wears; null = the best there is. */
  wears: BuddyId | null;
  eggs: Egg[];
  /** Rocks toward the next workshop egg. */
  meter: number;
  /** Eggs laid so far. */
  laid: number;
  /** Eggs since the last Epic one, feat eggs not counted. */
  sinceEpic: number;
  /** 0 until the first egg is laid. */
  seed: number;
  feats: FeatId[];
  /** Deeds other than feats that have laid their egg: 'shelf-3', 'chapter-3', 'titan-5', 'road-42', 'first', 'welcome'. */
  given: string[];
  /** The first egg, the quick one with Pip, is behind us. */
  firstDone: boolean;
}

export const EGG_ROCKS = 60;
export const FIRST_EGG_ROCKS = 15;
/** Rocks from one workshop egg to the next. */
export const EGG_EVERY = 400;
/** A workshop egg finds a place only while fewer than this wait. */
export const EGG_LINE = 5;
export const MAX_HELPERS = 2;

const MAX_ROCKS = 1e9;
const MAX_EGGS = 60;
const MAX_GIVEN = 200;
const DEED = /^[a-z]{1,12}(-\d{1,4})?$/;
const FEAT_IDS = new Set<string>(BUDDIES.flatMap((b) => (b.feat ? [b.feat] : [])));
const isFeat = (v: unknown): v is FeatId => typeof v === 'string' && FEAT_IDS.has(v);

export const blankBuddies = (): BuddiesSave => ({
  owned: {}, lead: null, helpers: [], wears: null, eggs: [], meter: 0, laid: 0, sinceEpic: 0, seed: 0, feats: [], given: [],
  firstDone: false,
});

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const int = (v: unknown, max: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const own = (save: BuddiesSave, id: BuddyId): boolean => save.owned[id] !== undefined;

/** A save from before there were eggs: every form the Buddy upgrade had reached is a friend already. */
function fromForms(chiselLevel: number): BuddiesSave {
  const save = blankBuddies();
  for (const form of OLD_FORMS) {
    if (chiselLevel < form.level) break;
    save.owned[form.id] = { rocks: 0, seen: true };
    if (save.lead) save.helpers.unshift(save.lead);
    save.lead = form.id;
  }
  // as many as stood on the bench before, the newest friends first
  save.helpers.length = Math.min(save.helpers.length, MAX_HELPERS, Math.max(0, buddyCount(chiselLevel) - 1));
  // Without a Buddy level it may be a brand new game: Pip's own egg is the welcome there.
  if (!save.lead) return save;
  save.firstDone = true;
  save.laid = 1;
  save.given = ['welcome'];
  save.eggs = [{ n: 1, kind: 'workshop', holds: null, rocks: 0, need: EGG_ROCKS, from: 'welcome' }];
  return save;
}

/** The identity of an egg inside one save. */
const eggKey = (e: Egg): string => e.from ?? `n${e.n}`;

function cleanEgg(raw: unknown): Egg | null {
  if (!isRecord(raw)) return null;
  const { kind } = raw;
  if (kind !== 'workshop' && kind !== 'place' && kind !== 'feat') return null;
  const n = int(raw.n, MAX_ROCKS);
  let holds = isBuddyId(raw.holds) ? raw.holds : null;
  let from = typeof raw.from === 'string' && DEED.test(raw.from) ? raw.from : undefined;
  if (kind === 'feat') {
    const feat = holds && getBuddy(holds).feat;
    if (!feat) return null;
    from = feat;
  } else if (holds && getBuddy(holds).feat) {
    holds = null; // only an edited save: what is inside is decided again
  }
  const need = raw.need === FIRST_EGG_ROCKS ? FIRST_EGG_ROCKS : EGG_ROCKS;
  return { n, kind, holds, rocks: int(raw.rocks, need), need, ...(from ? { from } : {}) };
}

/** Anything at all becomes a valid section. `chiselLevel` is the level of the Buddy upgrade, for old saves. */
export function sanitiseBuddies(raw: unknown, chiselLevel: number): BuddiesSave {
  if (!isRecord(raw)) return fromForms(chiselLevel);
  const save = blankBuddies();
  const owned = isRecord(raw.owned) ? raw.owned : {};
  for (const { id, feat } of BUDDIES) {
    const mine = Object.prototype.hasOwnProperty.call(owned, id) ? owned[id] : undefined;
    if (!isRecord(mine)) continue;
    save.owned[id] = { rocks: int(mine.rocks, MAX_ROCKS), seen: mine.seen === true };
    if (feat) save.feats.push(feat);
  }
  const seen = new Set<string>();
  for (const e of list(raw.eggs)) {
    const egg = cleanEgg(e);
    if (!egg || seen.has(eggKey(egg)) || save.eggs.length >= MAX_EGGS) continue;
    seen.add(eggKey(egg));
    save.eggs.push(egg);
  }
  save.feats = [...new Set([
    ...save.feats, ...list(raw.feats).filter(isFeat), ...save.eggs.flatMap((e) => (isFeat(e.from) ? [e.from] : [])),
  ])];
  save.given = [...new Set([
    ...list(raw.given).filter((g): g is string => typeof g === 'string' && DEED.test(g) && !isFeat(g)),
    ...save.eggs.flatMap((e) => (e.from && !isFeat(e.from) ? [e.from] : [])),
  ])].slice(0, MAX_GIVEN);
  save.laid = Math.max(int(raw.laid, MAX_ROCKS), ...save.eggs.map((e) => e.n));
  save.meter = int(raw.meter, EGG_EVERY);
  save.sinceEpic = int(raw.sinceEpic, 1_000);
  save.seed = int(raw.seed, 0xffffffff);
  save.firstDone = raw.firstDone === true || save.laid > 0 || Object.keys(save.owned).length > 0;
  save.wears = isBuddyId(raw.wears) && own(save, raw.wears) ? raw.wears : null;
  seat(save, raw.lead, list(raw.helpers));
  return save;
}

/**
 * The section of a whole save. One from before the eggs has its friends from the Buddy upgrade. Whoever has started over
 * stands at level 0 and must not lose one: a first shard asks for far more than all of them cost.
 */
export function buddiesOf(raw: Record<string, unknown>): BuddiesSave {
  const forms = int(raw.totalShards, 1e18) > 0 ? 20 : int(raw.chiselLevel, 999);
  const mine = sanitiseBuddies(raw.buddies, forms);
  // a Buddy level without any buddy: the section was never filled
  return forms > 0 && mine.laid === 0 && !mine.lead ? sanitiseBuddies(undefined, forms) : mine;
}

/** Puts these in their places as far as they are owned; somebody always leads once there is anybody. */
function seat(save: BuddiesSave, lead: unknown, helpers: readonly unknown[]): void {
  save.lead = isBuddyId(lead) && own(save, lead) ? lead : null;
  if (!save.lead) {
    for (const { id } of BUDDIES) {
      const rocks = save.owned[id]?.rocks;
      if (rocks !== undefined && (!save.lead || rocks > save.owned[save.lead]!.rocks)) save.lead = id;
    }
  }
  save.helpers = [...new Set(helpers)]
    .filter((id): id is BuddyId => isBuddyId(id) && own(save, id) && id !== save.lead)
    .slice(0, MAX_HELPERS);
}

/** Whether this egg of another copy was opened in `save`, which knows of it but has it no longer. */
function openedIn(save: BuddiesSave, egg: Egg, from: BuddiesSave): boolean {
  if (save.eggs.some((e) => eggKey(e) === eggKey(egg))) return false;
  if (egg.from) return save.given.includes(egg.from) || (save.feats as string[]).includes(egg.from);
  // Copies that went apart give one number to two eggs: one still waiting under it means this was not opened.
  return save.seed === from.seed && save.laid >= egg.n && !save.eggs.some((e) => e.n === egg.n);
}

/**
 * Two copies of one player's buddies; `a` is the save being played. Nobody is lost and no egg opens twice:
 * eggs come from the copy that has laid more, without those the other has opened, and with the eggs of
 * deeds that only the other knows. A repeat hatched on both keeps the larger mastery, never the sum.
 */
export function mergeBuddies(a: BuddiesSave, b: BuddiesSave): BuddiesSave {
  const [far, near] = b.laid > a.laid ? [b, a] : [a, b];
  const save = blankBuddies();
  for (const { id } of BUDDIES) {
    const x = a.owned[id];
    const y = b.owned[id];
    if (x || y) save.owned[id] = { rocks: Math.max(x?.rocks ?? 0, y?.rocks ?? 0), seen: !!(x?.seen || y?.seen) };
  }
  for (const egg of far.eggs) {
    if (openedIn(near, egg, far)) continue;
    const twin = near.eggs.find((e) => eggKey(e) === eggKey(egg) && (egg.from !== undefined || near.seed === far.seed));
    save.eggs.push({ ...egg, holds: egg.holds ?? twin?.holds ?? null, rocks: Math.max(egg.rocks, twin?.rocks ?? 0) });
  }
  for (const egg of near.eggs) {
    if (egg.from && !save.eggs.some((e) => e.from === egg.from) && !openedIn(far, egg, near)) save.eggs.push({ ...egg });
  }
  if (near === a) {
    // The game goes on from the copy that has laid less. An egg in its nest whose number belongs to another egg over
    // there was never opened there: it stays, under a name of its own so that it comes over only once.
    for (const egg of near.eggs) {
      if (egg.from) continue;
      const same = near.seed === far.seed && far.eggs.some((e) => eggKey(e) === eggKey(egg));
      // who hatched it over there would be there: without them the number was another egg's
      const own = near.seed !== far.seed || far.eggs.some((e) => e.n === egg.n && eggKey(e) !== eggKey(egg))
        || (!same && !!egg.holds && !far.owned[egg.holds]);
      const name = `kept-${egg.n}`;
      if (own && DEED.test(name) && !far.given.includes(name)) save.eggs.push({ ...egg, n: 0, from: name });
    }
  }
  save.laid = far.laid;
  save.seed = far.seed || near.seed;
  save.meter = near.laid === far.laid ? Math.max(near.meter, far.meter) : far.meter;
  save.sinceEpic = far.sinceEpic;
  save.feats = [...new Set([...a.feats, ...b.feats])];
  save.given = [...new Set([...a.given, ...b.given, ...save.eggs.flatMap((e) => (e.from && !isFeat(e.from) ? [e.from] : []))])];
  save.firstDone = a.firstDone || b.firstDone;
  save.wears = a.wears ?? b.wears;
  const first = a.lead ? a : b;
  seat(save, first.lead, first.helpers);
  return save;
}

/** Brings an owned buddy along: slot 0 leads, 1 and 2 keep him company. Whoever had the place swaps. */
export function bringBuddy(save: BuddiesSave, id: BuddyId, slot: 0 | 1 | 2): boolean {
  if (!own(save, id)) return false;
  const at = save.helpers.indexOf(id);
  if (slot === 0) {
    if (save.lead === id) return false;
    if (at >= 0) {
      if (save.lead) save.helpers[at] = save.lead;
      else save.helpers.splice(at, 1);
    }
    save.lead = id;
    return true;
  }
  const there = save.helpers[slot - 1];
  if (there === id) return false;
  if (save.lead === id) {
    // The bench is never without a lead: he can only change places with a helper.
    if (!there) return false;
    save.lead = there;
  } else if (at >= 0) {
    if (!there) return false;
    save.helpers[at] = there;
  }
  if (there) save.helpers[slot - 1] = id;
  else save.helpers.push(id);
  return true;
}
