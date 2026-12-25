/**
 * The cart mole: when he comes, what he carries and how long he stays. His prize is settled before he
 * steps out and rides in plain sight; missing him costs nothing.
 */
import type { CritterView, Reward } from '../shared/types';
import { BOOST_MULT, crackReward } from './balance';

/** Seconds of active play between two visits. */
export const MOLE_EVERY: readonly [number, number] = [150, 240];
/** Seconds one crossing takes. */
export const MOLE_CROSSING = 8;
/** He finds the workshop once this place is open: the first twenty minutes have enough to show. */
export const MOLE_FROM_PLACE = 3;
export const MOLE_BOOST = 10;
export const MOLE_COIN_CRACKS = 10;

export type MolePrize = 'coins' | 'boost' | 'keys' | 'chest';
/** What he may carry, and how often. The numbers his tip prints. */
export const MOLE_ODDS: ReadonlyArray<{ kind: MolePrize; chance: number; label: string }> = [
  { kind: 'coins', chance: 0.6, label: 'coins' },
  { kind: 'boost', chance: 0.2, label: `${BOOST_MULT}x coins` },
  { kind: 'keys', chance: 0.15, label: 'key' },
  { kind: 'chest', chance: 0.05, label: 'chest' },
];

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
  /** He steps out now (for tests), with this prize or a rolled one. */
  force(kind?: MolePrize): void;
}

export function prizeOf(kind: MolePrize, worth: number): Reward {
  return kind === 'coins' ? { kind, amount: crackReward(MOLE_COIN_CRACKS, worth) } : { kind, amount: kind === 'boost' ? MOLE_BOOST : 1 };
}

export function rollMolePrize(rng: () => number): MolePrize {
  let at = rng();
  for (const { kind, chance } of MOLE_ODDS) {
    at -= chance;
    if (at < 0) return kind;
  }
  return 'coins';
}

export function createCritter(deps: CritterDeps): Critter {
  let wait = -1; // seconds of active play until the next visit; -1: not settled yet
  let shown: CritterView | null = null;

  const comeOut = (kind: MolePrize): void => {
    shown = { t: 0, prize: prizeOf(kind, deps.worth()), golden: kind === 'chest' };
    wait = -1;
    deps.chosen();
  };

  return {
    update(dt, playing) {
      if (shown) {
        shown.t += dt / MOLE_CROSSING;
        if (shown.t >= 1) shown = null;
        return;
      }
      if (!playing) return;
      if (wait < 0) wait = MOLE_EVERY[0] + deps.rng() * (MOLE_EVERY[1] - MOLE_EVERY[0]);
      wait -= dt;
      if (wait <= 0) comeOut(rollMolePrize(deps.rng));
    },
    view: () => shown,
    claim() {
      const prize = shown?.prize ?? null;
      shown = null;
      return prize;
    },
    force: (kind) => comeOut(kind ?? rollMolePrize(deps.rng)),
  };
}
