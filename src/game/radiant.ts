/** Radiant crystals: a rare shining version of each crystal the player has already found. */
import type { CrystalDef, HitGrade, RadiantInfo, Rarity, SaveState } from '../shared/types';
import { MAX_TIER } from '../data/catalog';

/** A Radiant find pays this many times its crack. */
export const RADIANT_PAY = 3;

/** Whether this find is Radiant. Reads the save, never writes it. */
export function rollRadiant(_state: SaveState, _rng: () => number, _crystal: CrystalDef, _rarity: Rarity, _grade: HitGrade): boolean {
  return false;
}

/** What the full Radiant rows add to all coins: 1 = nothing yet. */
export function radiantMult(_state: SaveState): number {
  return 1;
}

export function radiantInfo(state: SaveState): RadiantInfo {
  return {
    open: false,
    dry: state.radiantDry,
    sureAt: 200,
    odds: { COMMON: 0, RARE: 0, EPIC: 0, MYTHIC: 0 },
    rows: Array.from({ length: MAX_TIER }, () => ({ found: 0, full: false })),
  };
}
