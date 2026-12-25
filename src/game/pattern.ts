/** Where the green sits on the timing meter, and how fast the needle runs. */
import type { ActiveGeode, NeedlePattern, Zones } from '../shared/types';
import { needleSpeed } from './balance';

export interface PatternRoll {
  pattern: NeedlePattern;
  bonus: number;
}

/** The pattern of a new rock. `special` rocks (Mega, golden, lesson) may ask for plain ones. */
export function rollPattern(_rng: () => number, _tier: number, _rock: Pick<ActiveGeode, 'seed' | 'isMega' | 'isGolden' | 'trait'>): PatternRoll {
  return { pattern: 'plain', bonus: 1 };
}

/** Move the greens of `zones` for this rock at this moment. Changes and returns the object it is given. */
export function applyPattern(zones: Zones, _geode: ActiveGeode, _age: number): Zones {
  zones.center = 0.5;
  zones.second = null;
  return zones;
}

export const needleSpeedFor = (tier: number, _streakStep: number): number => needleSpeed(tier);
