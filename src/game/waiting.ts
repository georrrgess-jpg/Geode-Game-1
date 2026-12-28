/** What waits for the player, counted off the save: the one source for every badge and dot. */
import { SKILL_POINTS_MAX, TUTORIAL_DONE } from './balance';
import { isReady } from '../buddy/eggs';
import { goalFor, type PinnedGoal } from '../data/rewards';
import { PASS_MAX_LEVEL, PASS_OPEN_LEVEL, questById, XP_PER_LEVEL } from '../pass/data';
import type { SaveState } from '../shared/types';

export interface WaitingCounts {
  chests: number;
  lanterns: number;
  /** Eggs ready to hatch. */
  eggs: number;
  keys: number;
  /** Finished goals still to be claimed: one of the lesson or a big one, all others pay by themselves. */
  goals: number;
  /** Tasks of today that are finished, their stamps not collected. */
  tasks: number;
  /** Prizes of the pass within reach. */
  prizes: number;
  /** Skill points. */
  points: number;
}

export function waitingCounts(state: Readonly<SaveState>): WaitingCounts {
  const learned = Object.values(state.skills).reduce((n, rank) => n + (rank ?? 0), 0);
  const { pass } = state;
  const open = state.tutorial >= TUTORIAL_DONE && state.artisanLevel >= PASS_OPEN_LEVEL;
  return {
    chests: state.chestsReady,
    lanterns: state.dig.lanterns,
    eggs: state.buddies.eggs.filter(isReady).length,
    keys: state.tutorial >= TUTORIAL_DONE ? state.vault.keys : 0,
    goals: (state.goals as PinnedGoal[]).filter((g) => {
      const def = goalFor(g.index, g.tier, g.worth, undefined, g.target);
      return g.progress >= def.target && (def.big || state.tutorial < TUTORIAL_DONE);
    }).length,
    tasks: open ? pass.daily.filter((q) => !q.claimed && q.progress >= (questById(q.id)?.target ?? Infinity)).length : 0,
    prizes: open ? Math.max(0, Math.min(PASS_MAX_LEVEL, Math.floor(pass.xp / XP_PER_LEVEL)) - pass.claimed.length) : 0,
    points: Math.max(0, Math.min(state.artisanLevel - 1, SKILL_POINTS_MAX) - learned),
  };
}
