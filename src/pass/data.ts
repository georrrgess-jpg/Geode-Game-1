/** Numbers and tables of the expedition pass: what gives xp, what the levels pay, what Today can ask for. */
import type { GameEvent, Reward } from '../shared/types';
import type { PassSystem } from './types';

/** The artisan level that opens the pass. */
export const PASS_OPEN_LEVEL = 5;
export const XP_PER_LEVEL = 300;
/** What a level took before version 8: a save from then is moved over once. */
export const XP_PER_LEVEL_V7 = 100;
/** Levels with a tile of their own; the later ones pay by extraReward. */
export const PASS_LEVELS = 20;
/** The last level that still pays in one season. */
export const PASS_MAX_LEVEL = 200;
export const PASS_XP_MAX = PASS_MAX_LEVEL * XP_PER_LEVEL;

export const SEASON_DAYS = 28;
/** Local calendar day the first season began, a Monday. */
export const SEASON_START = '2026-01-05';

/** A goal pays 2.5 times what it did, as it takes 2.5 times as long. */
export const XP = { goal: 25, boss: 10, place: 50, titan: 60 } as const;
/** What the three quests of a day pay, in the order they are shown. */
export const QUEST_XP = [25, 35, 45] as const;

const gems = (amount: number): Reward => ({ kind: 'gems', amount });
const keys = (amount: number): Reward => ({ kind: 'keys', amount });
const chest = (amount: number): Reward => ({ kind: 'chest', amount });
const boost = (amount: number): Reward => ({ kind: 'boost', amount });

/** Level 1 first. Small on purpose: the pass thanks for playing, it does not replace it. */
const TRACK: readonly (readonly Reward[])[] = [
  [gems(3)], [boost(20)], [gems(4)], [chest(1)], [keys(1), gems(10)],
  [gems(4)], [boost(20)], [chest(1)], [gems(5)], [keys(2), gems(10)],
  [gems(5)], [boost(20)], [chest(1)], [gems(6)], [chest(2), gems(15)],
  [gems(6)], [chest(1)], [boost(20)], [gems(8)], [keys(4), gems(25)],
];
/** Past the last tile: a key on every fifth level, a few gems on the others. */
const EXTRA: readonly (readonly Reward[])[] = [[keys(1)], [gems(5)]];
const extraReward = (level: number): readonly Reward[] => EXTRA[level % 5 === 0 ? 0 : 1]!;

/** Keys version 7 paid on the levels with a tile; every later one paid one. */
const KEYS_V7: Readonly<Record<number, number>> = { 4: 1, 10: 3, 13: 1, 20: 5 };
export const passKeysV7 = (level: number): number => KEYS_V7[level] ?? (level > PASS_LEVELS ? 1 : 0);

export const passRewards = (level: number): readonly Reward[] => TRACK[level - 1] ?? extraReward(level);
export const isBig = (level: number): boolean => level % 5 === 0 && level <= PASS_LEVELS;

// ---------- the calendar ----------
const DAY_MS = 86_400_000;
/** Whole local days since the first season began. Days are compared as dates, so summer time cannot shift them. */
export const daysSince = (day: string): number => Math.round((Date.parse(day) - Date.parse(SEASON_START)) / DAY_MS);
export const seasonOf = (day: string): number => Math.max(0, Math.floor(daysSince(day) / SEASON_DAYS));
/** Days until the season ends, today included. */
export const daysLeftOn = (day: string): number => {
  const d = daysSince(day) % SEASON_DAYS;
  return SEASON_DAYS - (d < 0 ? d + SEASON_DAYS : d);
};

/** One a season, thirteen a year. */
export const SEASON_NAMES = [
  'The amber trail', 'The salt road', 'The lantern pass', 'The river of slate', 'The fern valley', 'The copper hills', 'The long summer',
  'The sunken bay', 'The harvest moon', 'The cedar crossing', 'The ember coast', 'The misty ridge', 'The frost fair',
] as const;
export const seasonName = (season: number): string => SEASON_NAMES[Math.max(0, season) % SEASON_NAMES.length]!;

// ---------- Today ----------
export interface QuestDef {
  id: string;
  /** 0 the easy one, 2 the long one: the place in the list and in QUEST_XP. */
  step: 0 | 1 | 2;
  title: string;
  target: number;
  /** Keep the best single value instead of adding up. */
  best?: boolean;
  needs?: PassSystem;
  /** What this event is worth to the quest. */
  count(e: GameEvent): number;
}

const one = (yes: boolean): number => (yes ? 1 : 0);

/** All of them ask for play. Every step has quests that any player can do. */
export const QUESTS: readonly QuestDef[] = [
  {
    id: 'perfects', step: 0, title: 'Land 15 Perfect hits', target: 15,
    count: (e) => one(e.type === 'impact' && !e.isAuto && (e.grade === 'PERFECT' || e.grade === 'JACKPOT')),
  },
  { id: 'jackpots', step: 0, title: 'Hit 5 Jackpots', target: 5, count: (e) => one(e.type === 'impact' && !e.isAuto && e.grade === 'JACKPOT') },
  { id: 'rares', step: 0, title: 'Open 8 rare or better', target: 8, count: (e) => one(e.type === 'split' && e.result.rarity !== 'COMMON') },
  { id: 'chest', step: 0, title: 'Open a geode chest', target: 1, count: (e) => one(e.type === 'chest-opened') },

  { id: 'streak', step: 1, title: 'Reach a x10 streak', target: 10, best: true, count: (e) => (e.type === 'impact' ? e.streak : 0) },
  { id: 'frenzy', step: 1, title: 'Break 15 rocks in one Gold Fever', target: 15, best: true, count: (e) => (e.type === 'frenzy-end' ? e.count : 0) },
  { id: 'megas', step: 1, title: 'Break 2 Mega Geodes', target: 2, count: (e) => one(e.type === 'split' && e.result.isMega) },
  { id: 'recuts', step: 1, title: 'Make 3 clean cuts', target: 3, count: (e) => one(e.type === 'recut-result' && e.success) },

  { id: 'spots', step: 2, title: 'Hit 6 Mega weak spots', target: 6, count: (e) => one(e.type === 'mega-spot') },
  {
    id: 'epics', step: 2, title: 'Open 2 epic or better', target: 2,
    count: (e) => one(e.type === 'split' && (e.result.rarity === 'EPIC' || e.result.rarity === 'MYTHIC')),
  },
  { id: 'mole', step: 2, title: 'Catch the cart mole', target: 1, needs: 'mole', count: (e) => one(e.type === 'critter') },
  { id: 'titan', step: 2, title: 'Win a Titan fight', target: 1, needs: 'titan', count: (e) => one(e.type === 'titan-result' && e.won) },
  // a boss is news of the dig, not of the bench: the model counts it itself
  { id: 'boss', step: 2, title: 'Beat a Deep Dig boss', target: 1, needs: 'dig', count: () => 0 },
];

export const questById = (id: string): QuestDef | undefined => QUESTS.find((q) => q.id === id);

/** A number in [0,1) for a day and a salt, the same on every reload. */
function dice(day: string, salt: number): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < day.length; i++) h = Math.imul(h ^ day.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The three quests of a day, one of each step, only from what this player can already do. */
export function questsFor(day: string, open: (system: PassSystem) => boolean): QuestDef[] {
  return QUEST_XP.map((_, step) => {
    const from = QUESTS.filter((q) => q.step === step && (!q.needs || open(q.needs)));
    return from[Math.floor(dice(day, step + 1) * from.length)]!;
  });
}
