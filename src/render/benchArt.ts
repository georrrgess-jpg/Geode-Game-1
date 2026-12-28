/**
 * Which pictures the bench keeps decoded, and from when on. Decoded, one place's rock weighs 17 MB and all
 * hammers 11 MB, so the title only has the rock that stands there and the hammer in hand; the rest of the
 * place follows once Play has been pressed, and a place that was left goes after a while.
 */
import { CRYSTALS } from '../data/catalog';
import type { ActiveGeode, HammerVisual } from '../shared/types';
import { shellName } from './geodeSprites';
import { traitArt } from './geodeTraits';
import { forgetBefore } from './geodeUtil';
import { warmHammer } from './hammerRenderer';
import { hold, keep, preloadSprites, release } from './sprites';

/** Seconds a place that was left stays, should the player turn back. */
const LEFT_BEHIND = 40;
/** Seconds until what was painted from them goes: the new place has painted its own by then, and those are quickly made again. */
const REPAINTED = 12;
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

/** The scenery behind it. Next door is kept too: bgPlace.ts fetches it so that a trip sets off at once. */
const sceneOf = (tier: number): string => `place/${tier}-`;

let stocked = 0;
let forging: readonly string[] = [];

/** Is this one of the pictures the bench draws with? Then it is not to be let go with somebody else's. */
export const onBench = (name: string): boolean =>
  forging.includes(name) || (stocked > 0 && groupsOf(stocked).some((g) => name.startsWith(g)));

/** Decodes all that may drop at this place, and lets go of the place before. */
export function stockPlace(tier: number): Promise<unknown> {
  if (tier === stocked) return Promise.resolve();
  if (stocked) {
    const left = performance.now();
    setTimeout(() => forgetBefore(left), REPAINTED * 1000);
  }
  const near = (t: number): boolean => Math.abs(t - tier) <= 1;
  if (stocked) {
    for (const g of groupsOf(stocked)) release(g, LEFT_BEHIND, onBench);
    for (const t of [stocked - 1, stocked, stocked + 1]) if (t > 0 && !near(t)) release(sceneOf(t), LEFT_BEHIND);
  }
  for (const t of [tier - 1, tier, tier + 1]) if (t > 0) hold(sceneOf(t));
  stocked = tier;
  hold('geode/burst');
  return Promise.all([...groupsOf(tier).map((g) => keep(g)), preloadSprites('geode/burst', 'geode/trait')]);
}

/** The hammer in hand, the look it takes next, and the one a dig was begun with. */
export function stockHammers(...visuals: HammerVisual[]): Promise<void> {
  forging = visuals.map((v) => `hammer/${v}`);
  return preloadSprites(...forging).then(() => {
    for (const v of new Set(visuals)) if (forging.includes(`hammer/${v}`)) warmHammer(v);
  });
}
