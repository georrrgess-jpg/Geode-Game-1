/** The one goal the game points at. The bar and the Goals sheet both ask here, so they always name the same. */
import { TUTORIAL_DONE } from '../game/balance';
import { firstGoal, type FirstGoal, type FirstGoalId } from '../game/firstGoals';
import type { Engine, GoalView } from '../shared/types';
import { buddyIcon, chestIcon, cloverIcon, crystalsIcon, geodeIcon, goalsIcon, hammerIcon, streakIcon, trophyIcon } from './icons';

/** By so much of its way another goal must lead before it takes the place of the one shown. */
const GOAL_LEAD = 0.4;
/** The goal every new player starts with, and the one the lesson ends on. */
const LESSON_GOAL = 0;

export const FIRST_ICON: Record<FirstGoalId, () => string> = {
  crack: geodeIcon, power: hammerIcon, perfect: goalsIcon, streak: streakIcon, crystals: crystalsIcon, fortune: cloverIcon,
  rare: crystalsIcon, level: trophyIcon, pip: buddyIcon, chest: chestIcon,
};
/** One plain line that tells how to do each of the first ten. */
export const FIRST_HOW: Record<FirstGoalId, string> = {
  crack: 'Tap CRACK to split geodes',
  power: 'Tap the Power card above CRACK',
  perfect: 'Stop the sweep in the green window',
  streak: 'Land Perfect hits back to back',
  crystals: 'Every geode may hide a new one',
  fortune: 'Tap the Fortune card above CRACK',
  rare: 'Look for a rock in another colour',
  level: 'Every crack fills your badge',
  pip: 'It lies on your Level Road',
  chest: 'Tap the chest beside the rock',
};

export interface GoalNow {
  /** One of the first ten of a new game; else null. */
  first: FirstGoal | null;
  /** The ordinary goal that is nearest, whether or not it is the one pointed at. */
  goal: GoalView | null;
}

const ratio = (g: GoalView): number => g.progress / Math.max(1, g.def.target);
/** The number of the goal shown last, for each engine. */
const shown = new WeakMap<Engine, number>();

/** In a new game Power stops once until a level is reached: then that level is the aim, unless a prize lies there to be taken. */
function powerFirst(engine: Engine, first: FirstGoal | null): FirstGoal | null {
  if (!first || first.id === 'pip' || first.id === 'level' || (first.id === 'chest' && engine.chest().ready > 0)) return first;
  const s = engine.state();
  const { cap, nextCapLevel } = engine.upgradeLimit('hammer');
  if (nextCapLevel === null || s.hammerLevel < cap) return first;
  return { id: 'level', title: `Reach level ${nextCapLevel}: more Power`, have: s.artisanLevel, need: nextCapLevel };
}

export function goalNow(engine: Engine): GoalNow {
  const s = engine.state();
  const goals = engine.goals();
  if (s.tutorial < TUTORIAL_DONE) {
    // the lesson ends on this goal, so nothing takes its place until it is claimed
    const lesson = goals.find((g) => s.goals[g.slot]?.index === LESSON_GOAL) ?? goals.find((g) => g.done);
    if (lesson) return { first: null, goal: lesson };
    // claimed, and the lesson still speaks of the green: a goal about that, not about rocks nobody has met yet
    const green = goals.find((g) => g.def.type === 'perfect');
    if (green) return { first: null, goal: green };
  }
  // it stays with one goal until that is done, unless another is well ahead of it
  const kept = goals.find((g) => s.goals[g.slot]?.index === shown.get(engine));
  let best = goals.find((g) => g.done) ?? kept ?? goals[0];
  if (best && !best.done) for (const g of goals) if (ratio(g) > ratio(best) + (best === kept ? GOAL_LEAD : 0)) best = g;
  shown.set(engine, best ? (s.goals[best.slot]?.index ?? -1) : -1);
  return { first: powerFirst(engine, firstGoal(s)), goal: best ?? null };
}
