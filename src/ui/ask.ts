/**
 * What the game asks for: one thing on the goal bar, one badge on the stage, one gold dot in the dock. Every
 * system hands in what it has; the rules here choose. No pictures and no screen in this file.
 */
import { FORGE_COST, forgeStep } from '../game/forging';
import { onBoard } from '../game/firstGoals';
import { waitingCounts } from '../game/waiting';
import { HAMMERS, MAX_TIER, TIERS } from '../data/catalog';
import { MAX_LANTERNS } from '../dig/data';
import type { Engine, SaveState } from '../shared/types';

/** Order on the goal bar, sooner first. Whatever ranks after a goal never shows while there is one. */
export const RANK = {
  lesson: -10, news: 0, place: 10, prize: 16, shelf: 17, egg: 18, goal: 20, level: 30, last: 80,
} as const;

export interface Candidate {
  /** Changes when it is about something new. */
  id: string;
  rank: number;
  /** It keeps the bar until it is done, whatever its rank. */
  stays?: boolean;
}
/** Seconds a piece of news may borrow the bar, once. */
export const BORROW = 6;
/** And this long the goal then has it to itself, so that one can be held on to. */
export const GOAL_REST = 20;
/** These stay until the player has done them; everything else before a goal only borrows the bar. */
const STAYS = new Set<number>([RANK.lesson, RANK.shelf, RANK.egg]);
const stays = (c: Candidate): boolean => !!c.stays || STAYS.has(c.rank);

export interface BarPicker {
  pick<T extends Candidate>(all: readonly T[], seconds: number): T | null;
  /** What borrows the bar now has been up long enough, breaks and all: it goes at the next look. */
  enough(): void;
  reset(): void;
}

/** `seconds` is the time since the last look: it is counted for whatever was on the bar meanwhile. */
export function createBarPicker(): BarPicker {
  const spent = new Map<string, number>();
  let last: string | null = null;
  /** Seconds the goal has had since the last loan. */
  let rested = Infinity;
  return {
    pick(all, seconds) {
      if (last !== null) spent.set(last, (spent.get(last) ?? 0) + seconds);
      const before = last;
      const goal = all.some((c) => c.rank === RANK.goal);
      last = null;
      let best: (typeof all)[number] | null = null;
      for (const c of all) {
        const borrows = c.rank < RANK.goal && !stays(c);
        if (borrows && (spent.get(c.id) ?? 0) >= BORROW) continue;
        // (a new piece of the game and a place that can be paid for are told at once)
        if (borrows && goal && c.rank > RANK.place && c.id !== before && rested < GOAL_REST) continue;
        if (!best || c.rank < best.rank) best = c;
      }
      if (best && best.rank < RANK.goal && !stays(best)) last = best.id;
      if (last !== null && last !== before) rested = 0;
      else if (best?.rank === RANK.goal) rested += seconds;
      return best;
    },
    enough() {
      if (last !== null) spent.set(last, BORROW);
    },
    reset() {
      spent.clear();
      last = null;
      rested = Infinity;
    },
  };
}

export type DockKey = 'map' | 'shop' | 'skills' | 'shelf' | 'goals';
export interface Asks {
  bar: { id: string; label: string; text: string } | null;
  /** The one badge on the stage: the chest or the Deep Dig, whichever is fuller. */
  stage: 'chest' | 'dig' | null;
  /** The one button of the dock where a tap gives something new, and how much of it there is, where that can be counted. */
  dock: DockKey | null;
  dockCount: string;
  /** The Vault lights up: enough keys, and not looked at since. */
  vault: boolean;
}

/** Full, as far as the stage badge is concerned, and how long either may wait before it speaks up anyway. */
export const CHESTS_FULL = 3;
export const QUIET_SECONDS = 600;
/** Vault keys worth pointing at. */
export const KEYS_WAITING = 5;

export function stageBadge(chests: number, lanterns: number, quiet: number): Asks['stage'] {
  const chest = chests / CHESTS_FULL;
  const dig = lanterns / MAX_LANTERNS;
  if (chest <= 0 && dig <= 0) return null;
  if (chest < 1 && dig < 1 && quiet < QUIET_SECONDS) return null;
  return chest >= dig ? 'chest' : 'dig';
}

/** Under which name a button arrives on the board of a new game, where that is not its own. */
const PIECE: Partial<Record<DockKey, string>> = { shelf: 'crystals', shop: 'hammers' };

export interface DockOffer {
  key: DockKey;
  /** Changes when there is more behind it than at the last visit. */
  mark: string;
  count?: number;
}
/** What the save alone does not tell. */
export interface AlsoWaiting {
  /** Prizes of the pass. */
  pass: number;
  /** The daily gift. */
  gift: boolean;
  /** First finds since the shelf was last looked at. */
  finds: number;
  prestige: boolean;
}
const NOTHING_ELSE: AlsoWaiting = { pass: 0, gift: false, finds: 0, prestige: false };

/** Under Goals wait the big goals, finished tasks, prizes of the pass and the daily gift. The mark is how many. */
const GOALS = 'goals-';
const waitsIn = (mark: string): number => Number(mark.slice(GOALS.length));

/** The first place whose six crystals are all found and whose bonus has not been taken. */
export const fullRow = (s: Readonly<SaveState>): number | undefined =>
  TIERS.find((t) => !s.shelfClaimed.includes(t.tier) && t.crystalIds.every((id) => (s.discovered[id] ?? 0) > 0))?.tier;

/** What waits behind each button, best first. */
export function dockOffers(s: Readonly<SaveState>, nextTier: number | null, also = NOTHING_ELSE): DockOffer[] {
  const out: DockOffer[] = [];
  const { points, goals, tasks } = waitingCounts(s);
  if (nextTier !== null && s.coins >= nextTier) out.push({ key: 'map', mark: `place-${s.unlockedTier + 1}` });
  // a full row pays on every rock from then on, so it goes before the prizes
  const full = fullRow(s);
  if (full) out.push({ key: 'shelf', mark: `shelf-${s.shelfClaimed.length}-${full}` });
  const prizes = goals + tasks + also.pass;
  if (prizes || also.gift) {
    out.push({ key: 'goals', mark: `${GOALS}${prizes + (also.gift ? 1 : 0)}`, count: prizes });
  }
  if (points > 0) out.push({ key: 'skills', mark: `points-${s.artisanLevel}`, count: points });
  const hammer = HAMMERS.find((h) => !s.ownedHammers.includes(h.id) && s.gems >= h.gemCost);
  if (hammer) out.push({ key: 'shop', mark: `hammer-${hammer.id}` });
  else {
    const steps = s.ownedHammers.filter((id) => forgeStep(s, id) < 3 && s.gems >= FORGE_COST[forgeStep(s, id) as 0 | 1 | 2]);
    if (steps[0] && s.unlockedTier >= FORGE_PLACE) out.push({ key: 'shop', mark: `forge-${forgeStep(s, steps[0])}` });
  }
  if (also.finds > 0 && !full) out.push({ key: 'shelf', mark: `finds-${Object.keys(s.discovered).length}` });
  if (also.prestige && out[0]?.key !== 'map') out.push({ key: 'map', mark: 'prestige' });
  return out.filter((o) => onBoard(s, PIECE[o.key] ?? o.key));
}
/** Forging is told about from this place on. */
const FORGE_PLACE = Math.min(4, MAX_TIER);

/** Keys whose sheet the player has opened, with what waited there at the time. */
const seen = new Map<string, string>();
let quietFrom = 0;
let clock = 0;
/** Kinds of crystals found when the shelf was last open, or when this visit began. */
let shelved = -1;

function offersOf(engine: Engine): DockOffer[] {
  const s = engine.state();
  const found = Object.keys(s.discovered).length;
  if (shelved < 0) shelved = found;
  return dockOffers(s, engine.costs().nextTier, {
    pass: engine.pass.waiting(), gift: onBoard(s, 'gift') && engine.daily().claimable, finds: found - shelved, prestige: engine.prestigeInfo().eligible,
  });
}

/** A sheet was opened: its dot has done its work. */
export function visit(key: string, engine: Engine): void {
  if (key === 'vault') seen.set('vault', 'seen');
  for (const o of offersOf(engine)) if (o.key === key) seen.set(key, o.mark);
  if (key === 'shelf') shelved = Object.keys(engine.state().discovered).length;
}
/** What waited at the last look: once there is less of it, a chest was opened or a lantern used. */
let waited = 0;

/** Everything but the bar. `seconds` since the last call. */
export function askRest(engine: Engine, seconds: number): Omit<Asks, 'bar'> {
  clock += seconds;
  const s = engine.state();
  const { chests, lanterns, keys } = waitingCounts(s);
  // opening one starts the ten quiet minutes over
  if (chests + lanterns < waited) quietFrom = clock;
  waited = chests + lanterns;
  if (keys < KEYS_WAITING) seen.delete('vault');
  const offers = offersOf(engine);
  // what was collected is no news: only more than there was at the last visit lights the dot again
  const goals = offers.find((o) => o.key === 'goals');
  if (!goals) seen.delete('goals');
  else if (seen.has('goals') && waitsIn(goals.mark) < waitsIn(seen.get('goals')!)) seen.set('goals', goals.mark);
  const dock = offers.find((o) => seen.get(o.key) !== o.mark);
  const badge = stageBadge(onBoard(s, 'chest') ? chests : 0, onBoard(s, 'dig') ? lanterns : 0, clock - quietFrom);
  return { stage: badge, dock: dock?.key ?? null, dockCount: dock?.count ? String(dock.count) : '', vault: keys >= KEYS_WAITING && !seen.has('vault') };
}
export function forgetAsks(): void {
  seen.clear();
  quietFrom = clock;
  waited = 0;
  shelved = -1;
}
