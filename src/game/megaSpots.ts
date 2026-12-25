/** Weak spots that open on a Mega-Geode between its hits. */
import type { ActiveGeode, MegaSpot } from '../shared/types';

/** Added to the payout for each spot tapped. */
export const MEGA_SPOT_BONUS = 0.15;
/** Seconds they stay open. The needle waits for them. */
export const MEGA_SPOT_TIME = 1.2;
/** They open once the word on the blow (0.45 s) has cleared the rock, so none of their time is lost behind it. */
export const MEGA_SPOT_DELAY = 0.45;

/**
 * Where a crack can open, in rock units: all on the face of the big rock and above the pips, half a radius or more apart,
 * and none on the right shoulder where the hammer rests.
 */
const PLACES: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [[-0.62, -0.3], [0.28, 0.26], [-0.08, -0.62]],
  [[-0.5, 0.24], [0.05, -0.36], [0.5, 0.26]],
  [[-0.66, 0.1], [0, 0.28], [0.02, -0.5]],
  [[-0.34, -0.56], [-0.42, 0.22], [0.36, 0.14]],
];

/** The spots that open after hit number `hit`: two after the first, three after the second. */
export function megaSpotsFor(geode: ActiveGeode, hit: number): MegaSpot[] {
  if (!geode.isMega || hit < 1 || hit >= geode.hitsNeeded) return [];
  const set = PLACES[(geode.seed + hit * 3) % PLACES.length]!;
  return set.slice(0, Math.min(3, hit + 1)).map(([u, v], index) => ({ index, u, v, timeLeft: MEGA_SPOT_TIME, hit: false }));
}

/** The spot under a tap in rock units, or null. */
export function spotUnder(spots: readonly MegaSpot[], u: number, v: number, reach = 0.36): MegaSpot | null {
  let best: MegaSpot | null = null;
  let near = reach;
  for (const s of spots) {
    if (s.hit || s.timeLeft <= 0) continue;
    const d = Math.hypot(s.u - u, s.v - v);
    if (d < near) {
      near = d;
      best = s;
    }
  }
  return best;
}
