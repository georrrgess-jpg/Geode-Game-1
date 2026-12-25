/**
 * What makes one find differ from the next: the rock's look, the crystal's size and quality, the
 * rarity jump and how long the find is shown.
 */
import type { BreakStyle, CrackResult, CrystalDef, FindQuality, HitGrade, Rarity, RockLook } from '../shared/types';
import { FEVER_SPLIT_TIME, SPLIT_TIME } from './balance';

/** A small generator of its own, so a rock's look never uses up the game's dice. */
function dice(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The ways any rock may open. The spin is kept for Jackpots. */
export const PLAIN_BREAKS: readonly BreakStyle[] = ['halves', 'lid', 'shatter', 'peel'];
/** How many Jackpots open with the spin. */
const SPIN_SHARE = 0.6;
const MAX_TILT = (8 * Math.PI) / 180;

/** Fixed by the seed, so a rock keeps its look through a reload or a redraw. */
export function rollLook(seed: number, tier: number, grade?: HitGrade): RockLook {
  const roll = dice(seed ^ (tier * 0x9e37));
  const look: RockLook = {
    mirror: roll() < 0.5,
    tilt: (roll() * 2 - 1) * MAX_TILT,
    scale: 0.9 + roll() * 0.22,
    hue: (roll() * 2 - 1) * 6,
    breakStyle: PLAIN_BREAKS[Math.min(PLAIN_BREAKS.length - 1, Math.floor(roll() * PLAIN_BREAKS.length))]!,
  };
  if (roll() < SPIN_SHARE && grade === 'JACKPOT') look.breakStyle = 'spin';
  return look;
}

/** The look a rock breaks with: its own, but never the way the last one opened. */
export function breakLook(look: RockLook, seed: number, tier: number, grade: HitGrade, last: BreakStyle | null): RockLook {
  const style = rollLook(seed, tier, grade).breakStyle;
  if (style !== last) return style === look.breakStyle ? look : { ...look, breakStyle: style };
  const i = PLAIN_BREAKS.indexOf(style);
  return { ...look, breakStyle: PLAIN_BREAKS[(i + 1 + (seed % (PLAIN_BREAKS.length - 1))) % PLAIN_BREAKS.length]! };
}

export const QUALITY_NAME: readonly string[] = ['Small', 'Fine', 'Huge', 'Flawless'];
/** Share of finds of each quality. */
export const QUALITY_ODDS: readonly number[] = [0.6, 0.28, 0.1, 0.02];
/** A better blow moves this much from Small to the three better ones, in these parts. */
const LIFT: Record<HitGrade, number> = { MISS: 0, GOOD: 0, PERFECT: 0.05, JACKPOT: 0.1 };
const LIFT_PARTS = [0.55, 0.33, 0.12];
const QUALITY_PAY: readonly number[] = [0.94, 1, 1.25, 1.6];
/** How large the crystal is drawn. */
export const QUALITY_SCALE: readonly number[] = [0.85, 1, 1.15, 1.3];
/** Weight against the crystal's usual one, from and to: a better quality is always heavier. */
const WEIGHT: ReadonlyArray<readonly [number, number]> = [[0.55, 0.9], [0.9, 1.3], [1.3, 1.95], [1.95, 2.6]];

export function qualityOdds(grade: HitGrade): number[] {
  const lift = LIFT[grade];
  return QUALITY_ODDS.map((p, i) => (i === 0 ? p - lift : p + lift * LIFT_PARTS[i - 1]!));
}

/** What this kind of crystal usually weighs, in grams. */
export function usualWeight(id: string): number {
  let h = 7;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973;
  return 160 + (h % 280);
}

export function rollFind(rng: () => number, crystal: CrystalDef, grade: HitGrade): { size: number; quality: FindQuality } {
  const odds = qualityOdds(grade);
  let at = rng();
  let quality = 0;
  while (quality < 3 && at >= odds[quality]!) at -= odds[quality++]!;
  const [from, to] = WEIGHT[quality]!;
  return { size: Math.round(usualWeight(crystal.id) * (from + (to - from) * rng())), quality: quality as FindQuality };
}

/** What a find of this quality pays on top. Over many finds this comes to the plain pay. */
export function findMult(quality: FindQuality): number {
  return QUALITY_PAY[quality]!;
}

/** Of the rocks with a Rare or better inside, this many wear the shell one step below. */
export const JUMP_SHARE = 1 / 3;
const BELOW: Partial<Record<Rarity, Rarity>> = { RARE: 'COMMON', EPIC: 'RARE', MYTHIC: 'EPIC' };

/** The lower rarity the shell shows for a rock that will jump, or null when it shows the truth. */
export function disguise(rng: () => number, rarity: Rarity): Rarity | null {
  const below = BELOW[rarity];
  return below && rng() < JUMP_SHARE ? below : null;
}

/** A first find spends its last moments flying to the Crystals tab. */
export const FLIGHT_TIME = 0.45;
/** What a rarity jump adds to the hold before the shell gives. */
export const JUMP_HOLD = 0.42;
const SHOW: Record<Rarity, number> = { COMMON: SPLIT_TIME, RARE: 1.6, EPIC: 1.5, MYTHIC: 2.1 };
const GOLDEN_SHOW = 2.3;

/** Great finds take the whole stage: one beat, with the crystal brought up to the lens. */
export const isGreat = (rarity: Rarity, golden: boolean, isNew: boolean): boolean =>
  golden || rarity === 'EPIC' || rarity === 'MYTHIC' || (rarity === 'RARE' && isNew);

/** Seconds from the final impact to the next rock, or to the choice about a held find. */
export function showTime(result: Omit<CrackResult, 'showTime'>, fever: boolean, golden = false): number {
  if (fever) return FEVER_SPLIT_TIME;
  let t = golden ? Math.max(GOLDEN_SHOW, SHOW[result.rarity]) : SHOW[result.rarity];
  const offered = result.rarity === 'EPIC' || result.rarity === 'MYTHIC';
  // (a held find flies once the choice about it is made)
  if ((result.isNewCrystal || result.isNewTwin) && !offered) t += FLIGHT_TIME;
  if (result.jumpedFrom) t += JUMP_HOLD;
  return t;
}
