/** What a place brings, in at most three tiles. The journey there tells them (travel.ts), and each one is true for this very save. */
import { getTier } from '../data/catalog';
import { crackWorth, masteryStars } from '../game/balance';
import { MOLE_FROM_PLACE } from '../game/critter';
import { RULES, type PlaceRule } from '../game/placeRules';
import { spriteUrl } from '../render/sprites';
import { formatNum } from '../shared/theme';
import type { Engine } from '../shared/types';
import { titanFace } from '../titan/uiEntry';
import type { RewardChip } from './frame';
import { coinIcon, crystalsIcon, geodeIcon, trophyIcon } from './icons';

const COUNT = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'] as const;

/** The pay, against the place before as it paid until now; where that was no less, what a rock pays here. */
function pay(engine: Engine, tier: number): RewardChip {
  const { hammerLevel, tierCracks } = engine.state();
  const worth = (n: number): number => crackWorth({
    tier: n, hammerLevel, stars: masteryStars(tierCracks[n - 1] ?? 0), globalMult: engine.coinMultiplier(),
  });
  const more = tier > 1 ? worth(tier) / Math.max(1, worth(tier - 1)) : 1;
  const said = more >= 3 ? String(Math.round(more)) : more.toFixed(1).replace(/\.0$/, '');
  return { icon: coinIcon(), word: more > 1.05 ? `Rocks pay ${said} times more` : `A rock pays ${formatNum(worth(tier))}` };
}

/** The one new thing: the mole, a kind of rock, or the crystals not found yet. */
function fresh(engine: Engine, tier: number): RewardChip | null {
  if (tier === MOLE_FROM_PLACE) {
    const url = spriteUrl('critter/mole-0');
    return { icon: url ? `<img alt="" src="${url}">` : trophyIcon(), word: 'New here: the mole' };
  }
  const rule = (Object.keys(RULES) as PlaceRule[]).find((r) => RULES[r].place === tier);
  if (rule) return { icon: geodeIcon(), word: `New here: ${RULES[rule].name.toLowerCase()}` };
  const { discovered } = engine.state();
  const n = getTier(tier).crystalIds.filter((id) => !(discovered[id]! > 0)).length;
  return n ? { icon: crystalsIcon(), word: `${COUNT[n] ?? n} new ${n === 1 ? 'crystal' : 'crystals'}` } : null;
}

function titan(engine: Engine, tier: number): RewardChip | null {
  const t = engine.titan.view().titans.find((x) => x.tier === tier);
  if (!t || t.state === 'hidden') return null;
  const icon = titanFace(tier, t.rank > 0);
  if (t.nextRank !== null && t.fights === t.nextRank) return { icon, word: 'Its Titan is awake' };
  return t.rank ? null : { icon, word: 'A Titan sleeps here' };
}

export const placeFacts = (engine: Engine, tier: number): RewardChip[] =>
  [pay(engine, tier), fresh(engine, tier), titan(engine, tier)].filter((c) => c !== null);
