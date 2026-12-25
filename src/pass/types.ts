/** The expedition pass: a free 28-day track whose levels are earned with daily and weekly quests. */
export interface QuestState {
  id: string;
  progress: number;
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
}
