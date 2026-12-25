/** The cart mole: when he comes, what he carries and how long he stays. */
import type { CritterView, Reward } from '../shared/types';

export interface CritterDeps {
  rng: () => number;
  /** Coins of one normal crack now. */
  worth(): number;
  /** His prize is chosen: the engine saves. */
  chosen(): void;
}

export interface Critter {
  /** `playing`: tapped lately, and nothing on stage that he must stay clear of. */
  update(dt: number, playing: boolean): void;
  view(): CritterView | null;
  /** Caught: his prize, or null when he is not here. */
  claim(): Reward | null;
}

export function createCritter(_deps: CritterDeps): Critter {
  return { update() {}, view: () => null, claim: () => null };
}
