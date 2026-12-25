/** Weak spots that open on a Mega-Geode between its hits. */
import type { ActiveGeode, MegaSpot } from '../shared/types';

/** Added to the payout for each spot tapped. */
export const MEGA_SPOT_BONUS = 0.1;

/** The spots that open after hit number `hit`. */
export function megaSpotsFor(_geode: ActiveGeode, _hit: number): MegaSpot[] {
  return [];
}

/** The spot under a tap in rock units, or null. */
export function spotUnder(spots: readonly MegaSpot[], u: number, v: number, reach = 0.32): MegaSpot | null {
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
