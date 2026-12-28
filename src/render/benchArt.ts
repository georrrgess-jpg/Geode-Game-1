/**
 * Which pictures the bench keeps decoded, and from when on. Decoded, one place's rock weighs 17 MB and all
 * hammers 11 MB, so the title only has the rock that stands there and the hammer in hand; the rest of the
 * place follows once Play has been pressed, and a place that was left goes after a while.
 */
import { CRYSTALS } from '../data/catalog';
import type { ActiveGeode, HammerVisual } from '../shared/types';
import { shellName } from './geodeSprites';
import { traitArt } from './geodeTraits';
import { hold, keep, preloadSprites, release } from './sprites';

/** Seconds a place that was left stays, should the player turn back. */
const LEFT_BEHIND = 40;
/** The parts it opens into, and its plain self: the title shows that one, and the stones round a meteor are cut from it. */
const extras = (tier: number): string[] => [`geode/${tier}-half`, `geode/${tier}-bowl`, `geode/${tier}-common`, 'geode/burst'];

/** Everything the rock on the bench can show until it has been opened. */
export function rockArt(g: ActiveGeode): string[] {
  return [
    shellName(g.tier, g.rarity, g.isGolden), shellName(g.tier, g.hidden ?? g.rarity, g.isGolden), ...extras(g.tier),
    ...(g.hitsNeeded > 1 ? [`geode/${g.tier}-scar`] : []), ...(g.trait ? traitArt(g.tier, g.trait) : []),
    `crystal/${g.crystalId}`, ...(g.twinCrystalId ? [`crystal/${g.twinCrystalId}`] : []),
  ];
}

const groupsOf = (tier: number): string[] => [`geode/${tier}-`, ...CRYSTALS.filter((c) => c.tier === tier).map((c) => `crystal/${c.id}`)];

let stocked = 0;
let forging: readonly string[] = [];

/** Is this one of the pictures the bench draws with? Then it is not to be let go with somebody else's. */
export const onBench = (name: string): boolean =>
  forging.includes(name) || (stocked > 0 && groupsOf(stocked).some((g) => name.startsWith(g)));

/** Decodes all that may drop at this place, and lets go of the place before. */
export function stockPlace(tier: number): Promise<unknown> {
  if (tier === stocked) return Promise.resolve();
  if (stocked) for (const g of groupsOf(stocked)) release(g, LEFT_BEHIND, onBench);
  stocked = tier;
  hold('geode/burst');
  return Promise.all([...groupsOf(tier).map((g) => keep(g)), preloadSprites('geode/burst', 'geode/trait')]);
}

/** The hammer in hand, and the look it takes next. */
export function stockHammers(...visuals: HammerVisual[]): Promise<void> {
  forging = visuals.map((v) => `hammer/${v}`);
  return preloadSprites(...forging);
}
