/**
 * Radiant crystals: a rare shining version of each crystal the player has already found. The chance
 * grows with the crystal's own rarity, so the last slots of a row are no further off than the first.
 */
import type { CrystalDef, HitGrade, RadiantInfo, Rarity, SaveState } from '../shared/types';
import { TIERS } from '../data/catalog';

/** A Radiant find pays this many times its crack. */
export const RADIANT_PAY = 2;
/** After this many cracks without one, the next crystal still missing its Radiant is Radiant. */
export const RADIANT_SURE_AT = 200;
/** On a Perfect opening hit. */
export const RADIANT_ODDS: Readonly<Record<Rarity, number>> = { COMMON: 1 / 200, RARE: 1 / 60, EPIC: 1 / 20, MYTHIC: 1 / 5 };
export const RADIANT_GRADE: Readonly<Record<HitGrade, number>> = { MISS: 0, GOOD: 0.5, PERFECT: 1, JACKPOT: 2 };
/** Seconds a Radiant is shown on top of its crystal's usual time: the hush, and a good look. */
export const RADIANT_HUSH = 0.5;
export const RADIANT_LINGER = 0.7;

const found = (state: SaveState, id: string): boolean => (state.discovered[id] ?? 0) > 0;
export const hasRadiant = (state: SaveState, id: string): boolean => (state.radiant[id] ?? 0) > 0;

/** From this place on: the first twenty minutes have enough that is new. */
export const RADIANT_FROM_PLACE = 3;
/** They begin once any place has given all of its crystals. */
export const radiantOpen = (state: SaveState): boolean =>
  state.unlockedTier >= RADIANT_FROM_PLACE && TIERS.some((t) => t.crystalIds.every((id) => found(state, id)));

export const radiantChance = (rarity: Rarity, grade: HitGrade): number => Math.min(1, RADIANT_ODDS[rarity] * RADIANT_GRADE[grade]);

/** Whether this find is Radiant. Reads the save, never writes it; ask before the find is counted. */
export function rollRadiant(state: SaveState, rand: () => number, crystal: CrystalDef, rarity: Rarity, grade: HitGrade): boolean {
  if (grade === 'MISS' || !found(state, crystal.id) || !radiantOpen(state)) return false;
  if (state.radiantDry >= RADIANT_SURE_AT && !hasRadiant(state, crystal.id)) return true;
  return rand() < radiantChance(rarity, grade);
}

const inRow = (state: SaveState, ids: readonly string[]): number => {
  let n = 0;
  for (const id of ids) if (hasRadiant(state, id)) n++;
  return n;
};

/** How many places have all their crystals Radiant. */
export function radiantRows(state: SaveState): number {
  let rows = 0;
  for (const t of TIERS) if (inRow(state, t.crystalIds) === t.crystalIds.length) rows++;
  return rows;
}

export function radiantInfo(state: SaveState): RadiantInfo {
  return {
    open: radiantOpen(state),
    dry: Math.min(state.radiantDry, RADIANT_SURE_AT),
    sureAt: RADIANT_SURE_AT,
    odds: { ...RADIANT_ODDS },
    rows: TIERS.map((t) => {
      const n = inRow(state, t.crystalIds);
      return { found: n, full: n === t.crystalIds.length };
    }),
  };
}
