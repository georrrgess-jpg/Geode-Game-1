import type { RecutDial, RenderView } from '../shared/types';

/**
 * What the engine actually puts in view.recut: the frozen RecutDial plus the
 * fields the dial art needs to show timing and the outcome.
 */
export interface RecutDialState extends RecutDial {
  /** Seconds the dial has been sweeping. */
  t: number;
  /** The needle comes up to the green for the first time: from now on a tap cuts. Before, it could only lose. */
  armed: boolean;
  result: 'win' | 'miss' | null;
  /** Seconds since the dial was resolved. */
  resultT: number;
}

/**
 * The blade runs, but the needle is still far from the green: a tap now is the second half of a double tap, and it
 * could only halve the find. Whoever passes a finger or a key on to the game asks this first.
 */
export const tooEarly = (view: RenderView): boolean => {
  const dial = view.recut as RecutDialState | null;
  return dial !== null && dial.result === null && !dial.armed;
};

export const TAU = Math.PI * 2;

/** True when angle lies inside [start, start + size], wrapping at a full turn. */
export function inArc(angle: number, start: number, size: number): boolean {
  return (((angle - start) % TAU) + TAU) % TAU <= size;
}
