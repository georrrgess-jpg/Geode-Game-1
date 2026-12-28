/**
 * The first ten goals of a new game, one at a time in the order that teaches it. Each counts
 * from the moment it is shown, so they arrive one by one, and none comes back: what is done stays done through
 * Prestige. They pay nothing: the ordinary goals run on underneath.
 */
import { getCrystal } from '../data/catalog';
import { isReady } from '../buddy/eggs';
import type { SaveState } from '../shared/types';
import { TUTORIAL_DONE } from './balance';

/** The tip a save carries that began with an empty board (tutorial/staging.ts). */
export const NEW_GAME = 'v7-staged';
/** Its board was handed over whole, by skipping the lesson. */
export const SHOW_ALL = 'v7-show-all';
/** It began under the ladder of version 8, which has more steps than the one before. */
export const LADDER = 'v8-ladder';
/** What an older new game had open from the start: it stays open there. */
const ALWAYS_WAS = new Set(['levels', 'gift']);
/** Whether the button of this name has arrived on the player's board. */
export function onBoard({ tips }: Pick<SaveState, 'tips'>, piece: string): boolean {
  if (!tips.includes(NEW_GAME) || tips.includes(SHOW_ALL)) return true;
  // the Vault and the hammers once arrived as one, under this name
  if ((piece === 'vault' || piece === 'hammers') && tips.includes('v7-show-vault')) return true;
  if (tips.includes(`v7-show-${piece === 'vault' ? 'keys' : piece}`)) return true;
  return ALWAYS_WAS.has(piece) && !tips.includes(LADDER);
}
/** Marked by the engine when a chest is opened for the first time. */
export const CHEST_OPENED = 'v8-chest-opened';

/** Set for good once all ten are done, or for a save that was past them before they came. */
export const FIRST_DONE = 'v8-first-done';

export type FirstGoalId = 'crack' | 'power' | 'perfect' | 'streak' | 'crystals' | 'fortune' | 'rare' | 'level' | 'pip' | 'chest';
export interface FirstGoal {
  id: FirstGoalId;
  title: string;
  have: number;
  need: number;
}
const ORDER: readonly FirstGoalId[] = ['crack', 'power', 'perfect', 'streak', 'crystals', 'fortune', 'rare', 'level', 'pip', 'chest'];

/** These need their button on the board (staging.ts): until then the goal lets the next one go first. */
const NEEDS = new Set<FirstGoalId>(['fortune', 'chest']);

/**
 * What is remembered between two loads, as tips: `v8-did-<goal>`, and `v8-now-<goal>-<n>` for the one on the bar.
 * A goal that asks for a deed counts from the moment it is shown. For those that add up on the save, `n` is where it
 * stood then; for Perfect hits it is how many have been landed since.
 */
const DID = 'v8-did-';
const NOW = 'v8-now-';
type Marks = Pick<SaveState, 'tips'>;
const did = (s: Marks, id: FirstGoalId): boolean => s.tips.includes(DID + id);
const nowTip = (s: Marks): string | undefined => s.tips.find((t) => t.startsWith(NOW));

const COUNTS: Partial<Record<FirstGoalId, (s: Readonly<SaveState>) => number>> = {
  crack: (s) => s.totalCracks, power: (s) => s.hammerLevel - 1, fortune: (s) => s.luckLevel - 1,
};
const LANDED = new Set<FirstGoalId>(['perfect', 'streak']);

const yes = (v: boolean): number => (v ? 1 : 0);
/** `n` is the number remembered since it was shown. */
function goalOf(s: Readonly<SaveState>, id: FirstGoalId, n: number): FirstGoal {
  const since = (): number => Math.max(0, COUNTS[id]!(s) - n);
  const kinds = (): string[] => Object.keys(s.discovered).filter((k) => s.discovered[k]! > 0);
  switch (id) {
    case 'crack': return { id, title: 'Crack 3 geodes', have: since(), need: 3 };
    case 'power': return { id, title: 'Buy more Power', have: since(), need: 1 };
    case 'perfect': return { id, title: 'Land a Perfect hit', have: n, need: 1 };
    case 'streak': return { id, title: 'Land 3 Perfects in a row', have: n, need: 3 };
    case 'crystals': return { id, title: 'Find 3 different crystals', have: kinds().length, need: 3 };
    case 'fortune': return { id, title: 'Buy more Fortune', have: since(), need: 1 };
    case 'rare': return { id, title: 'Crack a Rare geode', have: yes(kinds().some((k) => getCrystal(k).rarity !== 'COMMON')), need: 1 };
    case 'level': return { id, title: 'Reach level 3', have: s.artisanLevel, need: 3 };
    case 'pip': {
      const egg = s.buddies.eggs.find((e) => e.from === 'first');
      if (egg && isReady(egg)) return { id, title: "Hatch Pip's egg", have: 0, need: 1 };
      return egg
        ? { id, title: "Warm Pip's egg", have: egg.rocks, need: egg.need + 1 }
        : { id, title: "Claim Pip's egg", have: yes(s.buddies.lead !== null), need: 1 };
    }
    case 'chest': return { id, title: 'Open a geode chest', have: yes(s.tips.includes(CHEST_OPENED)), need: 1 };
  }
}

/** The one on the bar now; null for a game that did not start with them, and once all are done. */
export function firstGoal(s: Readonly<SaveState>): FirstGoal | null {
  if (s.tutorial < TUTORIAL_DONE || !s.tips.includes(NEW_GAME) || s.tips.includes(FIRST_DONE)) return null;
  const tip = nowTip(s);
  if (!tip) return null;
  const [id, n] = tip.slice(NOW.length).split('-') as [FirstGoalId, string];
  return ORDER.includes(id) ? goalOf(s, id, Number(n) || 0) : null;
}

/** Whoever has opened so many rocks knows all of it. */
const PAST_THEM = 400;
/** Rocks the lesson takes at most: a game past that and without marks was begun when these goals were read off the save. */
const LESSON_ROCKS = 25;

/** Once after loading: a save from before the marks keeps what it has done, and one that is past the ten never sees them. */
export function settleFirstGoals(s: SaveState): void {
  if (!s.tips.includes(NEW_GAME) || s.tips.includes(FIRST_DONE)) return;
  if (s.totalShards > 0 || s.unlockedTier > 1 || s.totalCracks >= PAST_THEM) return finish(s);
  if (nowTip(s) || s.tips.some((t) => t.startsWith(DID)) || s.totalCracks <= LESSON_ROCKS) return;
  for (const id of ORDER) {
    const g = goalOf(s, id, LANDED.has(id) ? s.records.bestStreak : 0);
    if (g.have >= g.need) s.tips.push(DID + id);
  }
}

function finish(s: SaveState): void {
  s.tips = [...s.tips.filter((t) => !t.startsWith(DID) && !t.startsWith(NOW)), FIRST_DONE];
}

const LESSON_GOAL_ROCKS = 5;

/** Moves the row on: a goal that is met makes room for the next, which begins to count now. Cheap while nothing changes. */
export function stepFirstGoals(s: SaveState): void {
  if (s.tutorial < TUTORIAL_DONE || !s.tips.includes(NEW_GAME) || s.tips.includes(FIRST_DONE)) return;
  const on = firstGoal(s);
  if (on && on.have < on.need) return;
  s.tips = s.tips.filter((t) => !t.startsWith(NOW));
  if (on) s.tips.push(DID + on.id);
  for (const id of ORDER) {
    if (did(s, id) || (NEEDS.has(id) && !onBoard(s, id))) continue;
    // the lesson ended on five rocks: three more would teach nothing
    if (id === 'crack' && s.totalCracks >= LESSON_GOAL_ROCKS) {
      s.tips.push(DID + id);
      continue;
    }
    const from = COUNTS[id]?.(s) ?? 0;
    const g = goalOf(s, id, from);
    // what cannot be done again, like the third crystal, is simply behind us
    if (!COUNTS[id] && !LANDED.has(id) && g.have >= g.need) {
      s.tips.push(DID + id);
      continue;
    }
    s.tips.push(`${NOW}${id}-${from}`);
    return;
  }
  if (ORDER.every((id) => did(s, id))) finish(s);
}

/** A blow landed, `streak` Perfects in a row now. */
export function countFirstHit(s: SaveState, perfect: boolean, streak: number): void {
  const on = firstGoal(s);
  if (!on || !LANDED.has(on.id)) return;
  const n = perfect ? on.have + 1 : Math.min(on.have, streak);
  if (n === on.have) return;
  s.tips = s.tips.map((t) => (t.startsWith(NOW) ? `${NOW}${on.id}-${n}` : t));
}
