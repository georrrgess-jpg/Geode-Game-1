/** Art and small helpers shared by the Deep Dig screen (art: art/dig.py, finds). */
import { hammerVisual } from '../game/balance';
import { spriteUrl } from '../render/sprites';
import type { EquippedHammer, HammerVisual, SaveState } from '../shared/types';
import { formatNum } from '../shared/theme';
import { coinIcon, gemIcon, lanternIcon } from '../ui/icons';
import type { DigBossId, DigHaul, GearId, RelicId } from './types';

/** One symbol, one picture: what the icon set already has is not drawn again for the mine. */
const SAME: Record<string, string> = { 'relic-shield': 'icon/shield' };

export const digUrl = (name: string): string => spriteUrl(`dig/${name}`) ?? '';
export const digImg = (name: string, cls = 'ico'): string =>
  `<img class="${cls}" src="${SAME[name] ? spriteUrl(SAME[name]) ?? '' : digUrl(name)}" alt="" draggable="false">`;
/** The look of the hammer doing the digging; the plain one looks as its level has made it. */
export const hammerLook = (s: Readonly<SaveState>, hammer: string = s.equippedHammer): HammerVisual =>
  hammerVisual(s.hammerLevel, hammer as EquippedHammer);
export const hammerUrl = (s: Readonly<SaveState>, hammer: string = s.equippedHammer): string =>
  spriteUrl(`hammer/${hammerLook(s, hammer)}`) ?? digUrl('pick');
export const oreIcon = (): string => digImg('ore');

export interface Mood {
  key: 'soil' | 'crystal' | 'magma' | 'abyss';
  name: string;
  glow: string;
  /** Colours of the dirt, stone and hard rock that fly off. */
  chips: [string, string, string];
}

export const MOODS: readonly Mood[] = [
  { key: 'soil', name: 'Old Workings', glow: '#ffb04a', chips: ['#c07a44', '#cdae8a', '#8a6a66'] },
  { key: 'crystal', name: 'Crystal Grotto', glow: '#4ff0dc', chips: ['#4e8066', '#8faec0', '#6c98bc'] },
  { key: 'magma', name: 'Magma Deep', glow: '#ff6a24', chips: ['#84463a', '#7a5c60', '#6c585e'] },
  { key: 'abyss', name: 'Star Abyss', glow: '#8fc0ff', chips: ['#4c78c4', '#c4daf6', '#86a8e0'] },
];
/** The shaft changes after every boss. */
export const moodOf = (floor: number): Mood => MOODS[Math.min(MOODS.length - 1, Math.floor((Math.max(1, floor) - 1) / 5))]!;

export const BOSS_ART: Record<DigBossId, string> = {
  drifter: 'boss-soil', shell: 'boss-crystal', tremor: 'boss-magma', eye: 'boss-abyss',
};

/** The crystals of the workshop's shelf that come out of the veins, by tint (in the rock: dig/vein_<tint><0 or 1>). */
export const VEIN_CRYSTALS = [
  'golden-citrine', 'boreal-opal', 'phoenix-ruby', 'cryo-sapphire', 'emerald-spire', 'imperial-topaz',
] as const;
export const VEIN_COLORS = ['#ffc233', '#35ecd4', '#ff6c96', '#5cb2ff', '#8cf070', '#ff8a3a'] as const;

const RELIC_ART: Record<string, string> = {
  whetstone: 'hammer', tallow: 'flame', sieve: 'cog', purse: 'coin', timber: 'heart', pendulum: 'hourglass',
  flint: 'bolt', echo: 'star', resin: 'drop', gemnose: 'gem', wind: 'feather', lens: 'eye', powder: 'bomb',
  lodestone: 'magnet', fang: 'skull', daredevil: 'clover', vein: 'crown',
};
/** The name of a relic's picture, for the canvas. */
export const relicArt = (id: RelicId): string => {
  const name = `relic-${RELIC_ART[id] ?? 'gem'}`;
  return SAME[name] ?? `dig/${name}`;
};
export const relicImg = (id: RelicId, cls = 'ico'): string => digImg(`relic-${RELIC_ART[id] ?? 'gem'}`, cls);

const GEAR_ART: Record<Exclude<GearId, 'lamp'>, string> = { picks: 'pick', satchel: 'satchel', rope: 'relic-rope', assay: 'relic-scales' };
export const gearArt = (id: GearId): string => (id === 'lamp' ? lanternIcon() : digImg(GEAR_ART[id]));

/** Coins, gems and ore as pills; zero entries are left out unless `all`. */
export function haulHtml(h: DigHaul, all = false): string {
  const bit = (icon: string, n: number, cls: string): string =>
    all || n > 0 ? `<span class="dg-amt is-${cls}">${icon}<b>${formatNum(n)}</b></span>` : '';
  return bit(coinIcon(), h.coins, 'coins') + bit(gemIcon(), h.gems, 'gems') + bit(oreIcon(), h.ore, 'ore');
}
