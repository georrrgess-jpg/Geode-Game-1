/** What waits for the player, counted off the save: the one source for every badge and dot. */
import { SKILL_POINTS_MAX, TUTORIAL_DONE } from './balance';
import { goalFor, type PinnedGoal } from '../data/rewards';
import type { SaveState } from '../shared/types';

export interface WaitingCounts {
  chests: number;
  lanterns: number;
  eggs: number;
  keys: number;
  /** Finished goals still to be claimed: only during the lesson, all others pay by themselves. */
  goals: number;
  /** Skill points. */
  points: number;
}

export function waitingCounts(state: Readonly<SaveState>): WaitingCounts {
  const learned = Object.values(state.skills).reduce((n, rank) => n + (rank ?? 0), 0);
  return {
    chests: state.chestsReady,
    lanterns: state.dig.lanterns,
    eggs: 0, // no eggs in the game yet
    keys: state.tutorial >= TUTORIAL_DONE ? state.vault.keys : 0,
    goals: (state.goals as PinnedGoal[]).filter((g) => g.progress >= goalFor(g.index, g.tier, g.worth, undefined, g.target).target).length,
    points: Math.max(0, Math.min(state.artisanLevel - 1, SKILL_POINTS_MAX) - learned),
  };
}
