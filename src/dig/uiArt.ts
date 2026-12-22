/** Art, sound and small helpers shared by the Deep Dig screen (art: art/dig.py). */
import { hammerLookForLevel } from '../game/balance';
import { spriteUrl } from '../render/sprites';
import type { CrackResult, HitGrade, SaveState, SoundSystem } from '../shared/types';
import { formatNum } from '../shared/theme';
import { coinIcon, gemIcon, lanternIcon } from '../ui/icons';
import type { DigHaul, GearId, RelicId } from './types';

export const digUrl = (name: string): string => spriteUrl(`dig/${name}`) ?? '';
export const digImg = (name: string, cls = 'ico'): string =>
  `<img class="${cls}" src="${digUrl(name)}" alt="" draggable="false">`;
/** The picture of the hammer doing the digging; the plain one looks as its level has made it. */
export const hammerUrl = (s: Readonly<SaveState>, hammer: string = s.equippedHammer): string =>
  spriteUrl(`hammer/${hammer === 'standard' ? hammerLookForLevel(s.hammerLevel) : hammer}`) ?? digUrl('pick');
export const oreIcon = (): string => digImg('ore');

export interface Mood {
  key: 'soil' | 'crystal' | 'magma' | 'abyss';
  name: string;
  glow: string;
  mote: string;
  chips: string[];
  /** CSS filter that turns the pale stone chunks into this rock. */
  stone: string;
}

export const MOODS: readonly Mood[] = [
  { key: 'soil', name: 'Old Workings', glow: '#ffb04a', mote: '#ffd9a0', chips: ['#FFC53A', '#C98A52', '#FFF4DC'], stone: 'sepia(1) saturate(2.4) hue-rotate(-12deg) brightness(0.72)' },
  { key: 'crystal', name: 'Crystal Grotto', glow: '#3ff0e6', mote: '#aef8ff', chips: ['#41F5E3', '#7FB6FF', '#FFFFFF'], stone: 'sepia(1) saturate(2.6) hue-rotate(152deg) brightness(0.68)' },
  { key: 'magma', name: 'Magma Deep', glow: '#ff5a1e', mote: '#ffb23f', chips: ['#FF5A14', '#FFC22A', '#FFF0C0'], stone: 'sepia(1) saturate(2.2) hue-rotate(-40deg) brightness(0.45)' },
  { key: 'abyss', name: 'Star Abyss', glow: '#b45cff', mote: '#ffd6ff', chips: ['#FF6FD8', '#8FE0FF', '#FFE58A'], stone: 'sepia(1) saturate(3) hue-rotate(220deg) brightness(0.6)' },
];
/** The shaft changes after every boss. */
export const moodOf = (floor: number): Mood => MOODS[Math.min(MOODS.length - 1, Math.floor((Math.max(1, floor) - 1) / 5))]!;

const RELIC_ART: Record<string, string> = {
  whetstone: 'hammer', tallow: 'flame', sieve: 'cog', purse: 'coin', timber: 'heart', pendulum: 'hourglass',
  flint: 'bolt', echo: 'star', resin: 'drop', gemnose: 'gem', wind: 'feather', lens: 'eye', powder: 'bomb',
  lodestone: 'magnet', fang: 'skull', daredevil: 'clover', vein: 'crown',
};
export const relicImg = (id: RelicId, cls = 'ico'): string => digImg(`relic-${RELIC_ART[id] ?? 'gem'}`, cls);

const GEAR_ART: Record<Exclude<GearId, 'lamp'>, string> = { picks: 'pick', satchel: 'relic-shield', rope: 'relic-rope', assay: 'relic-scales' };
export const gearArt = (id: GearId): string => (id === 'lamp' ? lanternIcon() : digImg(GEAR_ART[id]));

/** Coins, gems and ore as pills; zero entries are left out unless `all`. */
export function haulHtml(h: DigHaul, all = false): string {
  const bit = (icon: string, n: number, cls: string): string =>
    all || n > 0 ? `<span class="dg-amt is-${cls}">${icon}<b>${formatNum(n)}</b></span>` : '';
  return bit(coinIcon(), h.coins, 'coins') + bit(gemIcon(), h.gems, 'gems') + bit(oreIcon(), h.ore, 'ore');
}

/**
 * The dig borrows the bench's sounds: each moment is told to the sound system as the event it most
 * resembles.
 */
export function digSounds(sound: SoundSystem) {
  return {
    swing: () => sound.handle({ type: 'swing', grade: 'GOOD', duration: 0.1, isAuto: false, needle: 0 }),
    hit(grade: HitGrade, combo: number, final: boolean) {
      sound.handle({
        type: 'impact', grade, hit: Math.min(4, 1 + combo), hitsNeeded: final ? 1 : 99, streak: combo,
        isAuto: false, isMega: false,
      });
    },
    shatter(boss: boolean) {
      const result = { isAuto: false, isMega: boss, rarity: boss ? 'EPIC' : 'RARE', trait: null, grade: 'PERFECT' };
      sound.handle({ type: 'split', result: result as unknown as CrackResult });
    },
    collapse() {
      sound.handle({ type: 'recut-result', success: false, coins: 0 });
      sound.ui('introImpact');
    },
    banked: () => sound.handle({ type: 'recut-result', success: true, coins: 0 }),
    milestone: () => sound.handle({ type: 'milestone', kind: 'hammer', level: 0, gems: 0 }),
  };
}
export type DigSounds = ReturnType<typeof digSounds>;
