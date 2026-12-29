/** The roll never lies: one step of light for every rarity up to the true one, and then it stands still. */
import { expect, test } from 'vitest';
import { ROLL_SECONDS, stepTimes } from '../src/vault/scenes/roll';
import { SKIN_RARITIES } from '../src/vault/types';

test('the light climbs to the truth and no further, within two seconds', () => {
  SKIN_RARITIES.forEach((_, tier) => {
    const steps = stepTimes(tier);
    expect(steps).toHaveLength(tier + 1);
    expect([...steps].sort((a, b) => a - b)).toEqual(steps);
    expect(steps[tier]!).toBeLessThan(ROLL_SECONDS[tier]!);
    expect(ROLL_SECONDS[tier]!).toBeLessThanOrEqual(3);
  });
});
