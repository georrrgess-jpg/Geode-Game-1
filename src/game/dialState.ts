import type { RecutDial } from '../shared/types';

/**
 * What the engine actually puts in view.recut: the frozen RecutDial plus the
 * fields the dial art needs to show timing and the outcome.
 */
export interface RecutDialState extends RecutDial {
  /** Seconds the dial has been sweeping. */
  t: number;
  result: 'win' | 'miss' | null;
  /** Seconds since the dial was resolved. */
  resultT: number;
}

export const TAU = Math.PI * 2;

/** True when angle lies inside [start, start + size], wrapping at a full turn. */
export function inArc(angle: number, start: number, size: number): boolean {
  return (((angle - start) % TAU) + TAU) % TAU <= size;
}
