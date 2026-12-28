/** Titans: one great geode per place, beaten by tapping weak spots as rings close on them. */
import type { Reward } from '../shared/types';
import type { Phase } from './data';
import type { Duel, DuelOptions } from './duel';
import type { StarKind } from './save';

/** The highest rank beaten; 0 = none. */
export type TitanMedal = 0 | 1 | 2 | 3;
/** Each Titan is fought at three ranks, one after the other, and each win is a medal. */
export type TitanRank = 1 | 2 | 3;

/** Saved with the game (SaveState.titan). Every list has one entry per place, in place order. */
export interface TitanSave {
  medals: number[]; // highest rank beaten
  best: number[]; // best score, at any rank
  attempts: number[];
  woken: number[]; // ranks whose "the Titan stirs" notice was shown, as tier * 10 + rank
  /** Three stars for each stage, as bits: see `starBit` in save.ts. Medals from before version 8 have none yet. */
  stars: number[];
  /** Duels lost since the last win, stage by stage: `losses[(tier - 1) * 3 + stage - 1]`. */
  losses: number[];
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
/** A decoy looks almost like a weak spot; leaving it alone is right, tapping it is a miss. */
export type SpotKind = 'weak' | 'decoy';

export interface FightResult {
  won: boolean;
  /** The rank that was fought. */
  rank: TitanRank;
  /** That rank for a win, 0 for a loss. */
  medal: TitanMedal;
  score: number;
  perfect: number;
  good: number;
  glance: number;
  miss: number;
  /** How many of the misses were taps on a decoy. */
  fooled: number;
}

export interface SpotView {
  id: number;
  kind: SpotKind;
  x: number;
  y: number;
  /** Where it moves while open, in picture sizes a second; both 0 for a spot that stays put. */
  dx: number;
  dy: number;
}

/**
 * One object that lives as long as the fight: its lists and their entries are filled in again by every
 * update and tap, so copy what has to be kept (`spent` entries and `done` never change once made).
 */
export interface FightView {
  rank: TitanRank;
  /** Turns over as the last spot of a phase is spent, so a rest already belongs to the phase ahead. */
  phase: 0 | 1 | 2;
  time: number; // seconds since the fight began
  hp: number;
  hpMax: number;
  /** Seconds left of the rest between two phases; 0 when there is none. */
  rest: number;
  /** Open spots. `ring` closes from 2.6 to 0; 1 = exactly on the spot. */
  spots: ReadonlyArray<SpotView & { ring: number }>;
  /** Spots starting to glow: shown ahead of their ring, and not to be hit yet. */
  next: ReadonlyArray<SpotView & { opensIn: number }>;
  /**
   * Every spot tapped or closed so far, in order, `at` that second of the fight. A decoy is listed only
   * when it was tapped: one left alone just closes.
   */
  spent: ReadonlyArray<{ id: number; kind: SpotKind; x: number; y: number; grade: SpotGrade; at: number }>;
  perfect: number;
  good: number;
  glance: number;
  miss: number;
  fooled: number;
  /** False once even Perfect taps on every spot left could not win. */
  winnable: boolean;
  done: null | FightResult;
}

export interface TitanFight {
  update(dt: number): void;
  /**
   * A tap in picture coordinates (0..1). What it hit, or null when no spot is under the finger.
   * `late` is how many seconds behind the screen the tap arrives: the ring is judged as it was then.
   */
  tap(x: number, y: number, late?: number): { id: number; kind: SpotKind; grade: SpotGrade } | null;
  view(): FightView;
}

export interface TitanEntry {
  tier: number;
  def: TitanDef;
  /** hidden: the place is not open yet. asleep: more cracks there will wake it. awake: it can be fought. */
  state: 'hidden' | 'asleep' | 'awake';
  /** The highest rank beaten; `medal` is the same number under the name the save uses. */
  rank: TitanMedal;
  medal: TitanMedal;
  /** The next rank to beat; null once all three are. */
  nextRank: TitanRank | null;
  /** Cracks until `nextRank` can be fought; 0 when it can, or when there is none. */
  cracksToWake: number;
  /** The rank `begin` would start now; a rank already beaten is a replay for score only. */
  fights: TitanRank | null;
  best: number;
  attempts: number;
  /** Won with rank III. */
  trophy: boolean;
  /** Its nine stars as bits, see `starBit` in save.ts. */
  stars: number;
  /** Duels lost at each stage since it was last won; from two on, offer `slower`. */
  losses: readonly [number, number, number];
  /** The phase a stage may be gone on from after a loss, until it is won or the game is closed; 0 = from the start. */
  goOn: readonly [Phase, Phase, Phase];
}

export interface TitanDuelOptions extends Pick<DuelOptions, 'slower' | 'spots'> {
  /** Any stage beaten, or the next one if it is awake. Left out: the one `fights` names. */
  stage?: TitanRank;
  /** No further than `goOn` of that stage; such a duel is for practice and pays nothing. */
  from?: Phase;
}

/** What a duel brought, in the moment it ended. */
export interface DuelPaid {
  newMedal: boolean;
  newStars: readonly StarKind[];
  /** The first win and the new stars together, already paid. */
  rewards: readonly Reward[];
}

export interface TitanDuel extends Duel {
  /** Null until it is over, and for a duel that no longer counts. */
  paid(): DuelPaid | null;
}

export interface TitanView {
  titans: readonly TitanEntry[];
  /** 0.05 for every rank II and rank III beaten. */
  coinBonus: number;
}

export interface TitanController {
  view(): TitanView;
  /**
   * The next unbeaten rank that is awake, or else the highest one beaten again. Null when that Titan can
   * not be fought. The fight pays and saves by itself when it ends.
   */
  begin(tier: number): TitanFight | null;
  /** The version 8 fight, under the same rules: null when it can not be fought, pays and saves by itself. */
  beginDuel(tier: number, options?: TitanDuelOptions): TitanDuel | null;
}
