/** Titans: one great geode per place, beaten in a duel at three stages (the code says rank, the player reads stage). */
import type { Reward } from '../shared/types';
import type { Phase } from './data';
import type { Duel, DuelOptions } from './duel';
import type { Mark } from './records';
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
  /** The chest for 24 stars has been paid: 0 or 1. */
  starChest: number;
  /** The local day the three fields below speak of, as 2026-01-31, or ''. */
  restlessDay: string;
  /** Today's restless Titan, or 0. */
  restlessTier: number;
  /** Its coins have been won today: 0 or 1. */
  restlessPaid: number;
  /** Other wins over stages already beaten that paid coins today. */
  replays: number;
  /** Best time over each stage, in tenths of a second, 0 for none, placed as in `losses`: see records.ts. */
  times: number[];
  /** Ranks awake in a save from before the late Titans slept longer, coded as in `woken`: they stay awake. */
  kept: number[];
}

export interface TitanDef {
  tier: number;
  id: string;
  name: string;
  blurb: string;
}

export interface FightResult {
  won: boolean;
  /** The rank that was fought. */
  rank: TitanRank;
  /** That rank for a win, 0 for a loss. */
  medal: TitanMedal;
  score: number;
  perfect: number;
  good: number;
  /** Hits taken, and how many of them by answering a feint. */
  hurt: number;
  fooled: number;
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
  /** The rank a duel would be at now; one already beaten is a replay for its open stars. */
  fights: TitanRank | null;
  best: number;
  attempts: number;
  /** Won with rank III. */
  trophy: boolean;
  /** Its nine stars as bits, see `starBit` in save.ts. */
  stars: number;
  /** Best time over each stage, in tenths of a second; 0 for none yet. */
  times: readonly [number, number, number];
  /** Duels lost at each stage since it was last won; from two on, offer `slower`. */
  losses: readonly [number, number, number];
  /** The phase a stage may be gone on from after a loss, until it is won or the game is closed; 0 = from the start. */
  goOn: readonly [Phase, Phase, Phase];
}

/** The one Titan of today that pays more. */
export interface RestlessView {
  tier: number;
  /** Beaten today already. */
  done: boolean;
  /** What the first win over it brings, on top of all else. */
  coins: number;
}

export interface TitanDuelOptions extends Pick<DuelOptions, 'slower' | 'spots'> {
  /** Any stage beaten, or the next one if it is awake. Left out: the one `fights` names. */
  stage?: TitanRank;
  /** No further than `goOn` of that stage; such a duel can win the medal and its prize, but no stars. */
  from?: Phase;
}

/** What a duel brought, in the moment it ended. */
export interface DuelPaid {
  newMedal: boolean;
  newStars: readonly StarKind[];
  /** The first win and the new stars together, already paid. */
  rewards: readonly Reward[];
  /** It was today's restless Titan, and this win paid its coins. */
  restless: boolean;
  /** What the clock said (tenths of a second), its mark, and the best before it, 0 for none. Null for a duel that does not count. */
  record: { time: number; mark: Mark; before: number; isBest: boolean } | null;
  /** A win over a stage already beaten that brought no coins: today's are used up. */
  dry: boolean;
}

export interface TitanDuel extends Duel {
  /** Null until it is over, and for a duel that no longer counts. */
  paid(): DuelPaid | null;
}

export interface TitanView {
  titans: readonly TitanEntry[];
  /** 0.05 for every rank II and rank III beaten. */
  coinBonus: number;
  /** Stars won, of `STARS_ALL`. */
  stars: number;
  /** The chest for 24 stars can be taken: two joined copies of a save may reach it without a win. */
  chestWaits: boolean;
  /** What any other win over a stage already beaten pays today, and how many more of them will. */
  replay: { coins: number; left: number };
  /** Stages with a bronze, silver and gold mark or better, of `MARKS_ALL` each. */
  marks: readonly [bronze: number, silver: number, gold: number];
  /** Null while every Titan sleeps, or on an unreadable clock. */
  restless: RestlessView | null;
}

export interface TitanController {
  view(): TitanView;
  /** Null when it can not be fought. The duel pays and saves by itself when it ends; only the one begun last counts. */
  beginDuel(tier: number, options?: TitanDuelOptions): TitanDuel | null;
  /** Take the chest that waits; false when there is none. */
  takeChest(): boolean;
}
