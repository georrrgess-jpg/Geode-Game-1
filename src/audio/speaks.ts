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
  /** Where a Dodge is to go: -1 left, 1 right. */
  side: number;
  /** How long a Hold is held (seconds): its tone stops when to let go. */
  hold: number;
  /** The buddy of the next `buddyCall`, `buddyHatch` or `buddyPick`. */
  buddy: BuddyId | null;
}

export const speaking: Speaks = { titan: 1, verb: 'parry', side: 1, hold: 1.2, buddy: null };

/** Say it just before `sound.ui(...)`; what is not named stays as it was. */
export function speaks(who: Partial<Speaks>): void {
  const other = who.titan !== undefined && who.titan !== speaking.titan;
  Object.assign(speaking, who);
  if (other) heeds.titan();
}

/** The sound system listens here for who comes on stage, to have that voice ready. */
export const heeds = { titan: (): void => {} };
