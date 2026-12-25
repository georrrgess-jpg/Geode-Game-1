/** Titans: one great geode per place, beaten by tapping weak spots as rings close on them. */

/** None, bronze, silver, gold. */
export type TitanMedal = 0 | 1 | 2 | 3;

/** Saved with the game (SaveState.titan). Every list has one entry per place, in place order. */
export interface TitanSave {
  medals: number[];
  best: number[]; // best score
  attempts: number[];
  woken: number[]; // places whose "the Titan stirs" notice was shown
}

export interface TitanDef {
  tier: number;
  id: string;
  name: string;
  blurb: string;
  /** Seven points of the Titan picture (0..1 of its sides) where weak spots can open. */
  anchors: ReadonlyArray<readonly [x: number, y: number]>;
}

export type SpotGrade = 'MISS' | 'GLANCE' | 'GOOD' | 'PERFECT';

export interface FightView {
  phase: 0 | 1 | 2;
  time: number; // seconds since the fight began
  hp: number;
  hpMax: number;
  /** Open spots. `ring` closes from 2.6 to 0; 1 = exactly on the spot. */
  spots: ReadonlyArray<{ id: number; x: number; y: number; ring: number }>;
  done: null | { won: boolean; medal: TitanMedal; score: number; perfect: number; miss: number };
}

export interface TitanFight {
  update(dt: number): void;
  /** A tap in picture coordinates (0..1). What it hit, or null when no spot is under the finger. */
  tap(x: number, y: number): { id: number; grade: SpotGrade } | null;
  view(): FightView;
}

export interface TitanEntry {
  tier: number;
  def: TitanDef;
  /** hidden: the place is not open yet. asleep: more cracks there will wake it. */
  state: 'hidden' | 'asleep' | 'awake';
  medal: TitanMedal;
  best: number;
  cracksToWake: number;
}

export interface TitanView {
  titans: readonly TitanEntry[];
  /** 0.01 for every medal held. */
  coinBonus: number;
}

export interface TitanController {
  view(): TitanView;
  /** Null when that Titan is not awake. The fight pays and saves by itself when it ends. */
  begin(tier: number): TitanFight | null;
}
