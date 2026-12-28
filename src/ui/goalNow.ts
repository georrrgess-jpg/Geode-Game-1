/** The one goal the game points at. The bar and the Goals sheet both ask here, so they always name the same. */
import { getTier } from '../data/catalog';
import { TUTORIAL_DONE } from '../game/balance';
import { firstGoal, NEW_GAME, type FirstGoal, type FirstGoalId } from '../game/firstGoals';
import type { Engine, GoalView, Reward } from '../shared/types';
import { isReady } from '../buddy/eggs';
import { pipEggIcon } from './art';
import { chestIcon, cloverIcon, crystalsIcon, geodeIcon, goalsIcon, hammerIcon, mapIcon, streakIcon, trophyIcon } from './icons';

/** By so much of its way another goal must lead before it takes the place of the one shown. */
const GOAL_LEAD = 0.4;
/** A goal that has not moved for so many rocks lets the next one have the bar. */
const STUCK_ROCKS = 20;
/** Until the second place is bought nothing asks for an upgrade that costs more than this share of its price: it would pull against the aim. */
const ASK_SHARE = 0.08;
/** The goal every new player starts with, and the one the lesson ends on. */
const LESSON_GOAL = 0;

/** One of the first ten, or the place to save for. */
export type AimId = FirstGoalId | 'place';
export type Aim = Omit<FirstGoal, 'id'> & { id: AimId };

export const FIRST_ICON: Record<AimId, () => string> = {
  crack: geodeIcon, power: hammerIcon, perfect: goalsIcon, streak: streakIcon, crystals: crystalsIcon, fortune: cloverIcon,
  rare: crystalsIcon, level: trophyIcon, pip: pipEggIcon, chest: chestIcon, place: mapIcon,
};
/** One plain line that tells how to do each of the first ten. */
export const FIRST_HOW: Record<AimId, string> = {
  crack: 'Tap CRACK to split geodes',
  power: 'Tap the Power card above CRACK',
  perfect: 'Stop the sweep in the green window',
  streak: 'Land Perfect hits back to back',
  crystals: 'Every geode may hide a new one',
  fortune: 'Tap the Fortune card above CRACK',
  rare: 'Look for a rock in another colour',
  level: 'Every crack fills your badge',
  pip: 'Crack rocks to warm it',
  chest: 'Tap the chest beside the rock',
  place: 'Its rocks pay three times as much',
};

/** How it stands with Pip's egg: it waits on the road, it is on its way, it warms, it can be hatched. */
export type PipStep = 'claim' | 'soon' | 'warm' | 'hatch';
/** The level of the road that brings the egg. */
const PIP_LEVEL = 3;
export function pipStep(engine: Engine): PipStep {
  const egg = engine.state().buddies.eggs.find((e) => e.from === 'first');
  return egg ? (isReady(egg) ? 'hatch' : 'warm') : engine.levelRoad().claimable.includes(PIP_LEVEL) ? 'claim' : 'soon';
}
export const PIP_HOW: Record<PipStep, string> = {
  claim: 'Tap to take it into your nest', soon: 'Crack rocks, it is on its way', warm: FIRST_HOW.pip, hatch: 'Tap to see who is inside',
};

/** Pip's egg in one go: the levels before it are collected with it. Null if the egg does not wait on the road. */
export function claimPip(engine: Engine): { title: string; got: Reward[] } | null {
  if (pipStep(engine) !== 'claim') return null;
  const due = engine.levelRoad().claimable.filter((level) => level <= PIP_LEVEL);
  const got = due.flatMap((level) => engine.claimLevel(level) ?? []);
  return { title: due.length === 1 ? `Level ${PIP_LEVEL} reward` : `${due.length} level rewards`, got };
}

export interface GoalNow {
  /** One of the first ten of a new game; else null. */
  first: Aim | null;
  /** The ordinary goal that is nearest, whether or not it is the one pointed at. */
  goal: GoalView | null;
}

const ratio = (g: GoalView): number => g.progress / Math.max(1, g.def.target);
/** The goal shown last, for each engine: its number, how far it was, at which rock it last moved, and the stuck one it took over from. */
const shown = new WeakMap<Engine, { index: number; progress: number; rock: number; parked: number }>();

/** In a new game Power stops once until a level is reached: from then on the purse is for the second place, unless a prize lies there to be taken. */
function powerFirst(engine: Engine, first: FirstGoal | null): Aim | null {
  const s = engine.state();
  if (!s.tips.includes(NEW_GAME) || s.unlockedTier > 1) return first;
  if (first?.id === 'pip' || first?.id === 'level' || (first?.id === 'chest' && engine.chest().ready > 0)) return first;
  const { cap, nextCapLevel } = engine.upgradeLimit('hammer');
  const { nextTier: cost, hammer, luck } = engine.costs();
  if (cost === null) return first;
  const dear = (first?.id === 'power' && hammer > cost * ASK_SHARE) || (first?.id === 'fortune' && luck > cost * ASK_SHARE);
  if (!dear && (nextCapLevel === null || s.hammerLevel < cap)) return first;
  return { id: 'place', title: `Save for ${getTier(s.unlockedTier + 1).place}`, have: Math.min(cost, Math.floor(s.coins)), need: cost };
}

/** Whether a goal may be asked for now: "Buy 5 upgrades" not while all of them are dear and the second place is still to come. */
function fits(engine: Engine, g: GoalView): boolean {
  const { nextTier, hammer, luck, chisel } = engine.costs();
  if (g.done || g.def.type !== 'upgrade' || engine.state().unlockedTier > 1 || nextTier === null) return true;
  const open = [['hammer', hammer], ['luck', luck], ['chisel', chisel]] as const;
  const s = engine.state();
  const level = { hammer: s.hammerLevel, luck: s.luckLevel, chisel: s.chiselLevel };
  return open.some(([kind, price]) => price <= nextTier * ASK_SHARE && level[kind] < engine.upgradeLimit(kind).cap);
}

export function goalNow(engine: Engine): GoalNow {
  const s = engine.state();
  const all = engine.goals();
  const fitting = all.filter((g) => fits(engine, g));
  const goals = fitting.length ? fitting : all;
  if (s.tutorial < TUTORIAL_DONE) {
    // the lesson ends on this goal, so nothing takes its place until it is claimed
    const lesson = goals.find((g) => s.goals[g.slot]?.index === LESSON_GOAL) ?? goals.find((g) => g.done);
    if (lesson) return { first: null, goal: lesson };
    // claimed, and the lesson still speaks of the green: a goal about that, not about rocks nobody has met yet
    const green = goals.find((g) => g.def.type === 'perfect');
    if (green) return { first: null, goal: green };
  }
  // it stays with one goal until that is done, unless another is well ahead of it
  const last = shown.get(engine);
  const indexOf = (g: GoalView): number => s.goals[g.slot]?.index ?? -1;
  let parked = last?.parked ?? -1;
  let kept = goals.find((g) => indexOf(g) === last?.index);
  if (kept && last && kept.progress === last.progress && s.totalCracks - last.rock >= STUCK_ROCKS) {
    // the nearest of the others has its turn; this one comes back when that one is stuck as well
    const stuck = kept;
    kept = goals.filter((g) => g !== stuck && !g.done).sort((a, b) => ratio(b) - ratio(a))[0] ?? stuck;
    parked = kept === stuck ? -1 : indexOf(stuck);
  }
  let best = goals.find((g) => g.done) ?? kept ?? goals[0];
  if (best && !best.done) for (const g of goals) if (indexOf(g) !== parked && ratio(g) > ratio(best) + (best === kept ? GOAL_LEAD : 0)) best = g;
  const index = best ? indexOf(best) : -1;
  if (index !== last?.index || best!.progress !== last.progress) shown.set(engine, { index, progress: best?.progress ?? 0, rock: s.totalCracks, parked });
  return { first: powerFirst(engine, firstGoal(s)), goal: best ?? null };
}
