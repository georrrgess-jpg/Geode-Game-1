/** Gold Fever as a frenzy: no needle, every tap is a strike, gold rocks pour in. */
import type { FrenzyView } from '../shared/types';

export interface FrenzyDeps {
  rng: () => number;
  duration: number;
  /** What one normal crack pays right now. */
  worth: number;
  best: number;
  tier: number;
}

export interface FrenzyHit {
  id: number;
  broke: boolean;
  giant: boolean;
  coins: number;
  total: number;
}

export interface Frenzy {
  update(dt: number): void;
  /** A strike without a place (the CRACK button, the keyboard): hits the ripest rock. */
  tap(): FrenzyHit | null;
  /** A strike on the stage, in rock units. */
  tapAt(u: number, v: number): FrenzyHit | null;
  view(): FrenzyView;
  done(): boolean;
}

/** Null: Gold Fever plays with the needle, as it always did. */
export function createFrenzy(_deps: FrenzyDeps): Frenzy | null {
  return null;
}
