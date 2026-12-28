/** The expedition pass: a free 28-day track whose levels are earned by playing. */
import type { Reward } from '../shared/types';

export interface QuestState {
  id: string;
  progress: number;
  /** Its stamps have been handed over. */
  claimed: boolean;
}

/** Saved with the game (SaveState.pass). */
export interface PassSave {
  season: number; // whole seasons of 28 local days since the first
  xp: number;
  claimed: number[]; // pass levels claimed
  day: string; // YYYY-MM-DD the daily quests belong to
  daily: QuestState[];
  week: number; // 0..3 inside the season
  weekly: QuestState[];
  /** Skins of finished seasons, now craftable with dust. */
  retired: string[];
  /** Points a level takes in this save. Missing before version 8, when it was 100. */
  per: number;
}

/** Parts of the game a quest may need before it can be asked for. */
export type PassSystem = 'mole' | 'titan' | 'dig';

export type PassTileState = 'claimed' | 'ready' | 'ahead';

export interface PassLevel {
  level: number;
  rewards: readonly Reward[];
  /** One of the four larger prizes. */
  big: boolean;
  state: PassTileState;
}

export interface PassQuest {
  id: string;
  title: string;
  progress: number;
  target: number;
  xp: number;
  /** Finished, its stamps still to be collected. */
  ready: boolean;
  /** Finished and collected. */
  done: boolean;
}

export interface PassView {
  open: boolean;
  /** Artisan level that opens the pass. */
  openAt: number;
  season: number;
  daysLeft: number;
  xp: number;
  /** Levels reached so far; 0 at the start of a season. */
  level: number;
  /** Xp inside the current level, and how much a level takes. */
  into: number;
  per: number;
  levels: PassLevel[];
  /** Levels past the last tile with a prize still to claim. */
  extra: number;
  quests: PassQuest[];
  /** Prizes a finished season paid by itself, until the player has seen the list. */
  paid: readonly Reward[];
}

export interface PassController {
  view(): PassView;
  /** Prizes that can be claimed now. Cheap: asked several times a second. */
  waiting(): number;
  /** Take the stamps of a finished task of today; 0 if there is nothing to take. What is left pays itself at midnight. */
  collect(id: string): number;
  claim(level: number): Reward[] | null;
  /** Every waiting prize as one hand. */
  claimAll(): Reward[] | null;
  /** The list of a finished season's prizes has been read. */
  seenPaid(): void;
}
