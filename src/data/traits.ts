/** Special rocks: names, plain-language rules and the one-time tip each is introduced with. */
import * as B from '../game/balance';
import type { RockTrait } from '../shared/types';

export interface TraitDef {
  id: RockTrait;
  name: string;
  /** One line for a badge or a list. */
  rule: string;
  /** First place it turns up in. */
  place: number;
  /** Id to hand to engine.markTip once the tip has been shown (see SaveState.tips). */
  tipId: string;
  tip: string;
}

const def = (id: RockTrait, name: string, rule: string, tip: string): TraitDef => ({
  id, name, rule, tip, place: B.TRAIT_PLACE[id], tipId: `trait-${id}`,
});

export const TRAITS: Record<RockTrait, TraitDef> = {
  studded: def('studded', 'Gem-studded', `Good or better drops 1 to ${B.STUDDED_GEMS_MAX} gems`,
    'Gems on the shell! Hit Good or better and they are yours.'),
  volatile: def('volatile', 'Volatile', `Faster pointer. Perfect pays ${B.VOLATILE_WIN_MULT}x, a Miss pays half`,
    `Unstable: the pointer moves faster! Perfect or Jackpot pays ${B.VOLATILE_WIN_MULT}x, but a Miss pays half.`),
  armored: def('armored', 'Armored', `Two hits, pays ${B.ARMORED_MULT}x`,
    `Armored! The first hit breaks the armor, the second opens it. Pays ${B.ARMORED_MULT}x.`),
  twin: def('twin', 'Twin', 'Two crystals inside', 'A twin geode: two crystals inside, and you are paid for both.'),
};
