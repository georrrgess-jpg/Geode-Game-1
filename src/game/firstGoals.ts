/**
 * The first ten goals of a new game, one at a time in the order that teaches it. They are read off the save,
 * so nothing can be missed or counted twice, and they pay nothing: the ordinary goals run on underneath.
 */
import { getCrystal } from '../data/catalog';
import type { SaveState } from '../shared/types';
import { TUTORIAL_DONE } from './balance';

/** The tip a save carries that began with an empty board (tutorial/staging.ts). */
export const NEW_GAME = 'v7-staged';
/** Its board was handed over whole, by skipping the lesson. */
export const SHOW_ALL = 'v7-show-all';
/** Whether the button of this name has arrived on the player's board. */
export const onBoard = (s: Pick<SaveState, 'tips'>, piece: string): boolean =>
  !s.tips.includes(NEW_GAME) || s.tips.includes(SHOW_ALL) || s.tips.includes(`v7-show-${piece}`);
/** Marked by the engine when a chest is opened for the first time. */
export const CHEST_OPENED = 'v8-chest-opened';

export type FirstGoalId = 'crack' | 'power' | 'perfect' | 'streak' | 'crystals' | 'fortune' | 'rare' | 'level' | 'pip' | 'chest';
export interface FirstGoal {
  id: FirstGoalId;
  title: string;
  have: number;
  need: number;
}

/** These need their button on the board (staging.ts): until then the goal lets the next one go first. */
const NEEDS = new Set<FirstGoalId>(['fortune', 'chest']);

export function firstGoals(s: Readonly<SaveState>): FirstGoal[] {
  const kinds = Object.keys(s.discovered).filter((id) => s.discovered[id]! > 0);
  const best = s.records.bestStreak;
  const egg = s.buddies.eggs.find((e) => e.from === 'first');
  const yes = (v: boolean): number => (v ? 1 : 0);
  return [
    { id: 'crack', title: 'Crack 3 geodes', have: s.totalCracks, need: 3 },
    { id: 'power', title: 'Buy more Power', have: yes(s.hammerLevel > 1), need: 1 },
    { id: 'perfect', title: 'Land a Perfect hit', have: best, need: 1 },
    { id: 'streak', title: 'Land 3 Perfects in a row', have: best, need: 3 },
    { id: 'crystals', title: 'Find 3 different crystals', have: kinds.length, need: 3 },
    { id: 'fortune', title: 'Buy more Fortune', have: yes(s.luckLevel > 1), need: 1 },
    { id: 'rare', title: 'Crack a Rare geode', have: yes(kinds.some((id) => getCrystal(id).rarity !== 'COMMON')), need: 1 },
    { id: 'level', title: 'Reach level 3', have: s.artisanLevel, need: 3 },
    egg
      ? { id: 'pip', title: "Warm Pip's egg", have: egg.rocks, need: egg.need + 1 }
      : { id: 'pip', title: "Claim Pip's egg", have: yes(s.buddies.lead !== null), need: 1 },
    { id: 'chest', title: 'Open a geode chest', have: yes(s.tips.includes(CHEST_OPENED)), need: 1 },
  ];
}

/** The one on the bar now; null for a game that did not start with them, and once all are done. */
export function firstGoal(s: Readonly<SaveState>): FirstGoal | null {
  if (s.tutorial < TUTORIAL_DONE || !s.tips.includes(NEW_GAME)) return null;
  const open = (g: FirstGoal): boolean => g.have < g.need && (!NEEDS.has(g.id) || onBoard(s, g.id));
  return firstGoals(s).find(open) ?? null;
}
