/** Content and numbers of the Deep Dig: relics, their combinations, gear, bosses, milestones and curves. */
import type { EquippedHammer, HammerId } from '../shared/types';
import type { DigHaul, GearDef, GearId, RelicDef, RelicId } from './types';

export const DIG_UNLOCK_CRACKS = 40;
/** Ordinary cracks that fill one lantern. */
export const LANTERN_CRACKS = 25;
export const MAX_LANTERNS = 5;
export const FIRST_LANTERNS = 2;
export const BOSS_EVERY = 5;
/** Every this many cleared floors, a relic is offered. */
export const RELIC_EVERY = 2;
export const OFFER_SIZE = 3;
export const MAX_FLOOR = 999;

// ---------- The rock and the needle ----------
export const BASE_STABILITY = 3;
export const BOSS_REPAIR = 1;
export const GOOD_DAMAGE = 10;
export const PERFECT_DAMAGE = 22;
/** Extra damage for each PERFECT in a row after the first, up to COMBO_CAP steps. */
export const COMBO_DAMAGE = 2;
export const COMBO_CAP = 6;
/** Seconds after a strike, or after a new rock, in which a tap is ignored. */
export const STRIKE_RECOVER = 0.28;
/** After a pause the needle waits this long, at least RESUME_GAP outside the target. */
export const RESUME_HOLD = 0.6;
export const RESUME_GAP = 0.12;
/** Ticks further apart than this mean the game was not running. */
export const TICK_GAP_MS = 400;

export const isBossFloor = (floor: number): boolean => floor > 0 && floor % BOSS_EVERY === 0;
export const hpFor = (floor: number): number => (20 + 3 * (floor - 1)) * (isBossFloor(floor) ? 2 : 1);
/** Half widths of the two zones, in needle units (the bar is 0..1). */
export const goodHalfFor = (floor: number): number => Math.max(0.045, 0.17 - 0.0085 * (floor - 1));
export const perfectShare = 0.36;
/** Full there-and-back needle cycles per second. */
export const speedFor = (floor: number): number => Math.min(1.1, 0.42 + 0.035 * (floor - 1));

// ---------- Bosses: every fifth floor, each with its own trick, in turn ----------
export type BossId = 'shifter' | 'shell' | 'tremor';
export const BOSSES: ReadonlyArray<{ id: BossId; name: string; text: string }> = [
  { id: 'shifter', name: 'The Drifter', text: 'The target never stops sliding.' },
  { id: 'shell', name: 'The Iron Shell', text: 'Only Perfect strikes bite deep.' },
  { id: 'tremor', name: 'The Tremor', text: 'The needle surges and stalls.' },
];
export const bossFor = (floor: number) =>
  isBossFloor(floor) ? BOSSES[(floor / BOSS_EVERY - 1) % BOSSES.length]! : null;
export const DRIFT_REACH = 0.18;
export const DRIFT_RATE = 2.1; // rad/s
export const SHELL_GOOD_MULT = 0.35;
export const SHELL_PERFECT_WIDTH = 1.25;
export const TREMOR_SWING = 0.45;
export const TREMOR_RATE = 3.2; // rad/s

// ---------- Haul ----------
/**
 * Coins of one floor in ordinary cracks at the current place. Floors 1..6 add up to 6, floors 1..12 to 20.
 */
const FLOOR_CRACKS = [0.6, 0.7, 0.8, 0.9, 2, 1, 1.6, 1.8, 2.1, 4, 2.1, 2.4];
/**
 * Floor coins are counted in the player's own recent average crack (Perfects, streaks, fever and rare finds
 * included), so a floor-6 bank is six of the cracks this player has really been making.
 */
/** A floor takes longer per crack's worth than the bench does, so each is paid a tenth over. */
export const DIG_PAY = 1.1;
// The average is kept in plain Good common cracks, so it follows upgrades and places at once.
export const CRACK_AVG_START = 4;
export const CRACK_AVG_WINDOW = 100;
/** One freak rock cannot move the average by more than this. */
export const CRACK_SAMPLE_CAP = 90;
export const floorCracks = (floor: number): number =>
  FLOOR_CRACKS[floor - 1] ?? Math.min(5, 2.4 + 0.2 * (floor - FLOOR_CRACKS.length)) * (isBossFloor(floor) ? 2 : 1);
/** Digging is work too: artisan XP per cracks' worth of a floor (a Perfect crack is 8, and a bench crack often brings more). */
export const XP_PER_CRACK = 10;
export const floorXp = (floor: number): number => Math.round(XP_PER_CRACK * floorCracks(floor));
export const floorOre = (floor: number): number => (2 + Math.floor(floor / 2)) * (isBossFloor(floor) ? 2 : 1);
/** Gems come from boss rocks: 2 at floor 5, 4 at floor 10, up to 10. */
export const floorGems = (floor: number): number => (isBossFloor(floor) ? Math.min(10, (2 * floor) / BOSS_EVERY) : 0);
export const emptyHaul = (): DigHaul => ({ coins: 0, gems: 0, ore: 0 });

// ---------- Relics ----------
export const RELICS: readonly RelicDef[] = [
  { id: 'whetstone', name: 'Whetstone', rarity: 'COMMON', text: 'Your strikes deal 25% more damage.' },
  { id: 'tallow', name: 'Tallow Wick', rarity: 'COMMON', text: 'Both target zones are 15% wider.' },
  { id: 'sieve', name: 'Ore Sieve', rarity: 'COMMON', text: 'Every floor gives 50% more ore.' },
  { id: 'purse', name: "Prospector's Purse", rarity: 'COMMON', text: 'Every floor gives 25% more coins.' },
  { id: 'timber', name: 'Timber Brace', rarity: 'COMMON', text: 'Gain one stability, now and as your limit.' },
  { id: 'pendulum', name: 'Brass Pendulum', rarity: 'COMMON', text: 'The needle moves 15% slower.' },
  { id: 'flint', name: 'Flint Spark', rarity: 'COMMON', text: 'Your first strike on each rock deals double damage.' },
  { id: 'echo', name: 'Echo Stone', rarity: 'RARE', text: 'A Perfect combo builds damage twice as fast.' },
  { id: 'resin', name: 'Amber Resin', rarity: 'RARE', text: 'Clearing a floor without a miss restores one stability.' },
  { id: 'gemnose', name: 'Gem Nose', rarity: 'RARE', text: 'A floor finished with a Perfect strike gives 1 gem.' },
  { id: 'wind', name: 'Second Wind', rarity: 'RARE', text: 'The first cave-in is stopped and leaves you one stability.' },
  { id: 'lens', name: "Geologist's Lens", rarity: 'RARE', text: 'The Perfect zone is 40% wider.' },
  { id: 'powder', name: 'Blast Powder', rarity: 'RARE', text: 'Every third Perfect in a row deals triple damage.' },
  { id: 'lodestone', name: 'Lodestone', rarity: 'RARE', text: 'Floors give 8% more coins for every relic you carry.' },
  { id: 'fang', name: 'Dragon Fang', rarity: 'EPIC', text: 'Perfect strikes also tear off 12% of the whole rock.' },
  { id: 'daredevil', name: 'Daredevil Charm', rarity: 'EPIC', text: 'Coins and ore are 60% higher, but you lose one stability.' },
  { id: 'vein', name: 'Golden Vein', rarity: 'EPIC', text: 'Every Perfect strike knocks coins into your haul.' },
];
export const RELIC_IDS: ReadonlySet<RelicId> = new Set(RELICS.map((r) => r.id));
export const RARITY_WEIGHT = { COMMON: 60, RARE: 30, EPIC: 10 } as const;
/** A golden vein pays this many ordinary cracks per Perfect. */
export const VEIN_CRACKS = 0.06;

/** Pairs of relics that do something more when carried together. */
export interface ComboDef {
  id: 'demolition' | 'pockets' | 'safety' | 'clockwork';
  name: string;
  text: string;
  relics: [RelicId, RelicId];
}
export const COMBOS: readonly ComboDef[] = [
  { id: 'demolition', name: 'Demolition', text: 'Blast Powder fires on every second Perfect.', relics: ['powder', 'echo'] },
  { id: 'pockets', name: 'Deep Pockets', text: 'Boss rocks give double gems.', relics: ['purse', 'sieve'] },
  { id: 'safety', name: 'Safety First', text: 'A cave-in keeps 25% more of the haul.', relics: ['timber', 'resin'] },
  { id: 'clockwork', name: 'Clockwork', text: 'A Perfect strike restores one stability every fifth combo.', relics: ['pendulum', 'lens'] },
];
export const comboActive = (c: ComboDef, relics: readonly RelicId[]): boolean => c.relics.every((r) => relics.includes(r));

// ---------- Gear ----------
export const GEAR: readonly GearDef[] = [
  { id: 'picks', name: 'Picks', text: '+12% strike damage per level.', maxLevel: 6 },
  { id: 'lamp', name: 'Lamp', text: '+7% wider target zones per level.', maxLevel: 5 },
  { id: 'satchel', name: 'Satchel', text: 'Keep 10% more of the haul in a cave-in per level.', maxLevel: 5 },
  { id: 'rope', name: 'Rope', text: '+1 stability per level.', maxLevel: 3 },
  { id: 'assay', name: 'Assay Scales', text: '+2% coins from every floor, level after level.', maxLevel: 999, repeatable: true },
];
export const ASSAY_STEP = 0.02;
export const GEAR_COSTS: Record<GearId, readonly number[]> = {
  picks: [60, 180, 450, 1000, 2200, 4500],
  lamp: [80, 240, 600, 1400, 3200],
  satchel: [50, 150, 400, 900, 2000],
  rope: [200, 800, 2800],
  assay: [],
};
/** The price of a gear's next level, or null at its maximum. The repeatable one climbs without end. */
export function gearCost(id: GearId, level: number): number | null {
  if (id === 'assay') return level >= 999 ? null : Math.min(1e15, Math.round((200 * 1.15 ** level) / 10) * 10);
  return GEAR_COSTS[id]?.[level] ?? null;
}
export const PICKS_STEP = 0.12;
export const LAMP_STEP = 0.07;
export const BASE_KEPT = 0.25;
export const SATCHEL_STEP = 0.1;
export const SAFETY_KEPT = 0.25;

// ---------- Depth milestones, each paid once ----------
export const DIG_HAMMERS: readonly HammerId[] = ['drill', 'ember', 'starfall'];
export const MILESTONES: ReadonlyArray<{ floor: number; hammer?: HammerId; gems: number; ore: number; label: string }> = [
  { floor: 5, hammer: 'drill', gems: 25, ore: 30, label: 'Drill hammer, 25 gems, 30 ore' },
  { floor: 10, hammer: 'ember', gems: 60, ore: 80, label: 'Ember hammer, 60 gems, 80 ore' },
  { floor: 15, hammer: 'starfall', gems: 150, ore: 200, label: 'Starfall hammer, 150 gems, 200 ore' },
  { floor: 20, gems: 200, ore: 500, label: '200 gems, 500 ore' },
  { floor: 25, gems: 300, ore: 900, label: '300 gems, 900 ore' },
  { floor: 30, gems: 500, ore: 1500, label: '500 gems, 1,500 ore' },
];

// ---------- Every relic found, paid once ----------
export const COLLECTION = { gems: 250, ore: 600, coins: 0.15, label: '250 gems, 600 ore and 15% more dig coins for good' } as const;

// ---------- What each equipped hammer does below ----------
export interface DigPerk {
  name: string;
  text: string;
  coins?: number; // extra share of floor coins
  zones?: number; // extra width of both zones
  perfectZone?: number; // extra width of the Perfect zone
  damage?: number; // extra share of all strike damage
  perfect?: number; // extra share of Perfect damage
  opener?: number; // extra share of the first strike on a rock
  combo?: number; // extra share of combo damage
  luck?: number; // extra weight of rare relics
  guard?: boolean; // the first miss of a run costs nothing
  stability?: number;
}
export const DIG_PERKS: Record<EquippedHammer, DigPerk> = {
  standard: { name: 'Trusty', text: 'No perk below. Special hammers each have one.' },
  magnet: { name: 'Lodestone Head', text: '15% more coins from every floor.', coins: 0.15 },
  guard: { name: 'Guard', text: 'The first miss of a run costs no stability.', guard: true },
  fever: { name: 'Hot Streak', text: 'Perfect combos build 50% more damage.', combo: 0.5 },
  prism: { name: 'Keen Edge', text: 'The Perfect zone is 15% wider.', perfectZone: 0.15 },
  lucky: { name: 'Relic Sense', text: 'Rare relics are offered more often.', luck: 0.8 },
  cosmic: { name: 'Cosmic Reach', text: '10% more coins and 8% wider zones.', coins: 0.1, zones: 0.08 },
  drill: { name: 'Bore', text: 'Your first strike on each rock deals 75% more damage.', opener: 0.75 },
  ember: { name: 'Searing', text: 'Perfect strikes deal 25% more damage.', perfect: 0.25 },
  starfall: { name: 'Falling Star', text: '1 extra stability and 15% more coins.', stability: 1, coins: 0.15 },
};
