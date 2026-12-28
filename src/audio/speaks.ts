import type { BuddyId } from '../buddy/roster';
import type { Verb } from '../titan/verbs';

/**
 * Who a sound is about. A name such as `duelWindup` or `buddyCall` is the same for every Titan, verb and
 * buddy; the scene says beforehand which one is on stage. All of it may be left out: then the sound falls
 * back on what the game's own events have told.
 */
export interface Speaks {
  /** The Titan on stage, 1 to 8. */
  titan: number;
  /** What the coming blow asks for. */
  verb: Verb;
  /** Which beat of the wind-up the next `duelWindup` is; 0 = told from how soon it follows the last, which a slowed lesson upsets. */
  beat: 0 | 1 | 2;
  /** The side the blow lands on: -1 left, 1 right, 0 all of the floor. The way out is the other one. */
  side: number;
  /** Where a Dodge went: -1 left, 1 right, 0 straight up; null = away from `side`. */
  away: number | null;
  /** Seconds from now until a Hold is to be let go, however early or late the thumb came down (`holdTone`): its tone stops then. */
  hold: number;
  /** The buddy of the next `buddyCall`, `buddyHatch` or `buddyPick`. */
  buddy: BuddyId | null;
}

export const speaking: Speaks = { titan: 1, verb: 'parry', beat: 0, side: 1, away: null, hold: 1.2, buddy: null };

/** The tone of a Hold may last this long and no longer: its recording ends a little later (seconds). */
export const LONGEST_HOLD = 2.2;

/**
 * How long the tone of a Hold sounds if it starts now, so that it ends as the beam does: `left` is what the
 * duel says (negative after the blow), `rate` how fast its clock runs. Null: too soon, ask again.
 */
export function holdTone(left: number, beam: number, rate = 1): number | null {
  const rest = (left + beam) / rate;
  return rest > LONGEST_HOLD ? null : Math.max(0, rest);
}

/** Say it just before `sound.ui(...)`; what is not named stays as it was. */
export function speaks(who: Partial<Speaks>): void {
  const other = who.titan !== undefined && who.titan !== speaking.titan;
  Object.assign(speaking, who);
  if (other) heeds.titan();
}

/** The sound system listens here for who comes on stage, to have that voice ready. */
export const heeds = { titan: (): void => {} };
