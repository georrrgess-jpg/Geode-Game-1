/**
 * The perk of a special hammer: Perfects light its pips, and with all of them lit the next Perfect that
 * opens a rock sets it off for a little extra. What the hammer does all the time stays in balance.ts.
 * Pips live for the session and start over with another hammer.
 */
import type { EquippedHammer, HammerId, PerkView } from '../shared/types';

/** Perfects that fill it. */
export const PERK_PIPS = 8;

export interface PerkDef {
  /** The name of the show. */
  name: string;
  /** What it brings, as the stage says it. */
  gives: string;
  /** The same in one line, for the shop. */
  line: string;
  /** Extra coins, as a share of the crack that set it off. */
  share?: number;
  gems?: number;
  /** Cracks toward the next geode chest, and toward Gold Fever. */
  chest?: number;
  fever?: number;
  /** Spare shields (one is kept). */
  shield?: number;
}

export const PERKS: Record<HammerId, PerkDef> = {
  magnet: { name: 'Coin pull', gives: '+5% coins', line: 'Pulls 3 big coins out of the rock, worth 5% of the crack', share: 0.05 },
  guard: { name: 'Spare shield', gives: '+1 streak save', line: 'Raises a spare shield that saves one more streak', shield: 1 },
  fever: { name: 'Flame burst', gives: '+1 to Fever', line: 'Counts as one more crack toward Gold Fever', fever: 1 },
  prism: { name: 'Rainbow flash', gives: '+1 gem', line: 'Splits the light and leaves 1 gem', gems: 1 },
  lucky: { name: 'Clover shower', gives: '+1 gem', line: 'Rains four-leaf clovers and leaves 1 gem', gems: 1 },
  cosmic: { name: 'Comet strike', gives: '+10% coins', line: 'A comet hits the rock for 10% of the crack', share: 0.1 },
  drill: { name: 'Deep bore', gives: '+1 to chest', line: 'Counts as one more crack toward the next chest', chest: 1 },
  ember: { name: 'Ring of fire', gives: '+5% coins', line: 'Burns 5% more coins out of the crack', share: 0.05 },
  starfall: { name: 'Falling star', gives: '+1 gem', line: 'A star falls and leaves 1 gem', gems: 1 },
};

/** Coins on top of a crack worth `coins`. */
export const perkCoins = (id: HammerId, coins: number): number => {
  const share = PERKS[id].share ?? 0;
  return share > 0 ? Math.max(1, Math.floor(coins * share)) : 0;
};

export type PerkStep = 'none' | 'pip' | 'full' | 'fire';

export interface Perks {
  /** A Perfect or a Jackpot with this hammer; `opens` when it was the blow that opened the rock. */
  hit(hammer: EquippedHammer, opens: boolean): PerkStep;
  /** Null for a hammer without a perk. The same object every time. */
  view(hammer: EquippedHammer): PerkView | null;
  addShield(): void;
  /** True when a spare shield was there to take. */
  takeShield(): boolean;
  /** Every pip at once (for tests). */
  fill(): void;
  reset(): void;
}

export function createPerks(): Perks {
  const view: PerkView = { id: 'magnet', pips: 0, max: PERK_PIPS, ready: false, shield: false };
  const reset = (): void => {
    view.pips = 0;
    view.ready = view.shield = false;
  };
  const hold = (hammer: HammerId): void => {
    if (view.id === hammer) return;
    reset();
    view.id = hammer;
  };
  return {
    hit(hammer, opens) {
      if (hammer === 'standard') return 'none';
      hold(hammer);
      if (view.ready) {
        if (!opens) return 'none';
        view.pips = 0;
        view.ready = false;
        return 'fire';
      }
      view.pips++;
      view.ready = view.pips >= view.max;
      return view.ready ? 'full' : 'pip';
    },
    view(hammer) {
      if (hammer === 'standard') return null;
      hold(hammer);
      return view;
    },
    addShield: () => void (view.shield = true),
    takeShield() {
      const had = view.shield;
      view.shield = false;
      return had;
    },
    fill() {
      view.pips = view.max;
      view.ready = true;
    },
    reset,
  };
}
