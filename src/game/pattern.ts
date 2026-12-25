/** Where the green sits on the timing meter, and how fast the needle runs. */
import type { ActiveGeode, NeedlePattern, Zones } from '../shared/types';
import { needleSpeed } from './balance';

export interface PatternRoll {
  pattern: NeedlePattern;
  bonus: number;
}

/** What each pattern pays. A shrinking green pays for the last blow alone; the others for the whole rock. */
export const PATTERN_PAY: Record<NeedlePattern, number> = { plain: 1, offset: 1.25, twin: 1.5, drift: 1.5, shrink: 2 };
/** The first rocks of a save keep the green where the lesson put it. */
export const PATTERN_AFTER_CRACKS = 20;
/** The meter shows the pattern this long before the needle sets off. */
export const PATTERN_SHOW = 0.45;
/** Share of ordinary rocks, and the first place that has them. */
export const OFFSET_SHARE = 0.25;
export const OFFSET_PLACE = 2;
export const DRIFT_SHARE = 0.1;
export const DRIFT_PLACE = 5;
/** Share of Megas whose last blow shrinks: a Mega earns as much as four rocks, so double pay on every one is too much. */
export const SHRINK_SHARE = 0.25;

const OFFSET_NEAR = 0.12; // closer to the middle than this would not look moved
const OFFSET_FAR = 0.22;
const TWIN_AT = [0.3, 0.7] as const;
const TWIN_WIDTH = 0.6;
const DRIFT_REACH = 0.12;
const DRIFT_SECONDS = 4;
const SHRINK_BY = 0.3;
const SHRINK_SECONDS = 2;
export const PLAIN_ROLL: PatternRoll = { pattern: 'plain', bonus: 1 };

/** A second number from a rock's seed, so its other looks and its pattern do not move together. */
function draw(seed: number, salt: number): number {
  let h = Math.imul(seed ^ Math.imul(salt, 0x9e3779b1), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 0x1_0000_0000;
}

/** The pattern of a new rock. It comes from the seed alone, so the same rock always asks the same question. */
export function rollPattern(tier: number, rock: Pick<ActiveGeode, 'seed' | 'isMega' | 'isGolden' | 'trait'>): PatternRoll {
  const of = (pattern: NeedlePattern): PatternRoll => ({ pattern, bonus: PATTERN_PAY[pattern] });
  if (tier < OFFSET_PLACE) return PLAIN_ROLL;
  const roll = draw(rock.seed, 1);
  if (rock.isMega) return roll < SHRINK_SHARE ? of('shrink') : PLAIN_ROLL;
  if (rock.trait === 'twin') return of('twin');
  // one hard thing at a time: fast and armored rocks keep a plain green, and a golden one is a gift
  if (rock.isGolden || rock.trait === 'volatile' || rock.trait === 'armored') return PLAIN_ROLL;
  if (roll < OFFSET_SHARE) return of('offset');
  if (tier >= DRIFT_PLACE && roll < OFFSET_SHARE + DRIFT_SHARE) return of('drift');
  return PLAIN_ROLL;
}

const second = { center: TWIN_AT[1], scale: 1 };

/**
 * Move the greens of `zones` for this rock. `age` is how long the needle has been free since the last
 * blow: it stands still while a strike lands, so what is seen at the tap is what is scored.
 * Changes and returns the object it is given.
 */
export function applyPattern(
  zones: Zones, geode: Pick<ActiveGeode, 'pattern' | 'seed' | 'hitsDone' | 'hitsNeeded'>, age: number,
): Zones {
  zones.center = 0.5;
  zones.second = null;
  switch (geode.pattern) {
    case 'offset': {
      const side = draw(geode.seed, 2) < 0.5 ? -1 : 1;
      zones.center = 0.5 + side * (OFFSET_NEAR + (OFFSET_FAR - OFFSET_NEAR) * draw(geode.seed, 3));
      break;
    }
    case 'twin':
      zones.center = TWIN_AT[0];
      zones.second = second;
      zones.jackpotHalf *= TWIN_WIDTH;
      zones.perfectHalf *= TWIN_WIDTH;
      zones.goodHalf *= TWIN_WIDTH;
      break;
    case 'drift':
      zones.center = 0.5 + DRIFT_REACH * Math.sin((age / DRIFT_SECONDS) * Math.PI * 2);
      break;
    case 'shrink':
      if (geode.hitsDone >= geode.hitsNeeded - 1) {
        const k = 1 - SHRINK_BY * Math.min(1, Math.max(0, age / SHRINK_SECONDS));
        zones.jackpotHalf *= k;
        zones.perfectHalf *= k;
      }
      break;
  }
  return zones;
}

/** The figure on the meter's tag right now: a Mega shows its own on the last blow only. */
export const patternPay = (geode: Pick<ActiveGeode, 'pattern' | 'patternBonus' | 'hitsDone' | 'hitsNeeded'>): number =>
  geode.pattern === 'shrink' && geode.hitsDone < geode.hitsNeeded - 1 ? 1 : geode.patternBonus;

/** Every step of the streak ladder makes the needle a little faster. */
export const STREAK_SPEEDUP = 0.03;
export const needleSpeedFor = (tier: number, streakStep: number): number =>
  needleSpeed(tier) * (1 + STREAK_SPEEDUP * Math.max(0, streakStep));
