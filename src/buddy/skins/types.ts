/** One new look of a buddy, one module: src/buddy/skins/<id>.ts with a BuddySkin as its default export (found by ./index.ts). */
import type { BuddyRarity, BuddyId } from '../roster';
import type { BuddyModule } from '../types';

export type LookRarity = BuddyRarity | 'PRIMORDIAL';
/** The three deeds that win a Primordial look. */
export type SkinFeat = 'stars24' | 'places9' | 'crystals54';

export interface BuddySkin {
  /** Letters only, and no buddy's id. */
  id: string;
  buddy: BuddyId;
  name: string;
  /** One sentence, at most 60 characters. */
  blurb: string;
  rarity: 'EPIC' | 'LEGENDARY' | 'CELESTIAL' | 'PRIMORDIAL';
  /** Only a Primordial one has it: it never lies in a capsule. */
  feat?: SkinFeat;
  /** id = the skin's id, pack = 'buddy-<id>', pictures buddy/<id>_<part> with a <id>_still; same feet, size, tip and grip as the buddy. */
  module: BuddyModule;
  /** Drawn at the rock when its tool lands, under 0.7 s, in shell pixels: `r` is the rock's radius, `age` in seconds. No canvas is made in here. */
  strike?(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, r: number): void;
  /** Its unlock scene, 4 to 7 s, built like a hatch scene; the same object as module.hatch. */
  debut: BuddyModule['hatch'];
}
/** How long a strike effect may last, in seconds. */
export const STRIKE_TIME = 0.7;
