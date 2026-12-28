/**
 * What a thumb can do in a duel and how it is judged. Pure numbers: seconds in, a word out.
 * The fight that uses them is in duel.ts, the strings of blows in decks.ts.
 */
import type { DuelPose } from './bodyTypes';
import type { TitanRank } from './types';

export type Verb = 'parry' | 'dodge' | 'hold' | 'strike';
export type Side = 'left' | 'right';
export type SwipeDir = Side | 'up';
export type Limb = 'L' | 'R' | 'both' | 'mouth' | 'body' | 'prop';

/** One blow, as data. `at` is the second of its string in which it lands. */
export interface Move {
  verb: Verb;
  limb: Limb;
  at: number;
  /** How long before `at` it shows itself, any stop in the middle included. */
  windup: number;
  pose: DuelPose;
  /** feint: it never lands, leave it alone. delay: it stops for STALL seconds, then lands. */
  sign?: 'feint' | 'delay';
  /** Dodge: the half that is hit. Left out: both halves shake, any way out is good. */
  side?: Side;
  /** Dodge: something stands on the other half, so the way out is up. */
  blocked?: boolean;
  /** Dodge: shown before the string and not again. */
  hidden?: boolean;
  /** A cell of the body that flies or falls; a drawn stone where the body has none. */
  prop?: string;
  /** Hold: how long the beam lasts. */
  beam?: number;
  /** The Sphinx: eyes in the order they blink, and which of those blinks (if any) is a lie. */
  order?: readonly number[];
  lie?: number;
  /** A rally: which throw of how many this is, from 0. */
  rally?: readonly [turn: number, of: number];
}

// ---------- Times ----------
export const PARRY_WINDUP = [0.9, 0.78, 0.66] as const;
export const DODGE_WINDUP = 1;
export const HOLD_WINDUP = 0.8;
export const WINDUP_MIN = 0.6;
/** The fist that stops: this long, and it starts again this long before it lands. */
export const STALL = 0.3;
export const STALL_LEFT = 0.24;
export const SLOWER = 1.2;

export const GOOD = 0.15;
export const PERFECT = 0.075;
/** Letting go is harder to time than tapping. */
export const LET_GO_GOOD = 0.2;
export const LET_GO_PERFECT = 0.1;
/** A tap that is too early may be tried again while this much is left. */
export const SECOND_CHANCE = 0.2;
/** A swipe still counts this long after the floor is hit, and is Perfect this shortly before it. */
export const DODGE_LATE = 0.12;
export const DODGE_PERFECT = 0.4;
/** A thumb still answering the blow before is not judged on the new one. */
export const CARRY_OVER = 0.2;

// ---------- Damage ----------
export const ARMOUR = 100;
export const HURT = { good: 6, perfect: 10, strike: 7, last: 14, lit: 3 } as const;
/** Good answers in a row that light the hammer and one flame. */
export const ROW = 5;
export const FLAMES = [5, 5, 4] as const;
/** The last of a plate only ever falls to the hammer, in the second opening or later. */
export const LAST_BIT = 21;

export const windupOf = (verb: Verb, stage: TitanRank, slower = false): number =>
  (verb === 'dodge' ? DODGE_WINDUP : verb === 'hold' ? HOLD_WINDUP : PARRY_WINDUP[stage - 1]!) * (slower ? SLOWER : 1);

export type Grade = 'perfect' | 'good' | 'early' | 'late';
/** `off` is seconds after the blow landed; negative is before. */
export const judge = (off: number, good: number = GOOD, perfect: number = PERFECT): Grade =>
  Math.abs(off) <= perfect ? 'perfect' : Math.abs(off) <= good ? 'good' : off < 0 ? 'early' : 'late';

/** The way out of a blow to the floor. */
export function dodges(move: Move, dir: SwipeDir): boolean {
  if (!move.side) return true;
  if (move.blocked) return dir === 'up';
  return dir !== 'up' && dir !== move.side;
}

/** How far a wind-up has come, 0 to 1, `left` seconds before it lands: a delayed one stands still for a while. */
export function windupAt(move: Move, left: number): number {
  const { windup } = move;
  if (left <= 0) return 1;
  if (move.sign !== 'delay') return Math.max(0, 1 - left / windup);
  const moving = windup - STALL;
  const stop = 1 - STALL_LEFT / moving;
  if (left > STALL_LEFT + STALL) return Math.max(0, (windup - left) / moving);
  return left > STALL_LEFT ? stop : 1 - left / moving;
}

// ---------- The last blow ----------
/** Degrees the needle travels in one pass. */
export const ARC = 150;
export const GREEN = 34;
export const GREEN_PERFECT = 12;
export const PASS_TIME = [1.7, 1.5, 1.35] as const;
/** After this many passes the hammer falls by itself: a win, but no clean break. */
export const PASSES = 8;
export const judgeNeedle = (degrees: number, green: number): Grade => {
  const off = degrees - green;
  return Math.abs(off) <= GREEN_PERFECT / 2 ? 'perfect' : Math.abs(off) <= GREEN / 2 ? 'good' : off < 0 ? 'early' : 'late';
};
