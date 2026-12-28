/** Content and numbers of the Deep Dig: the floor, relics, gear, bosses, milestones and curves. */
import type { EquippedHammer, HammerId } from '../shared/types';
import type { DigBossId, DigHaul, GearDef, GearId, RelicDef, RelicId } from './types';

export const DIG_UNLOCK_CRACKS = 40;
/** Ordinary cracks that fill one lantern. */
export const LANTERN_CRACKS = 25;
export const MAX_LANTERNS = 5;
export const FIRST_LANTERNS = 2;
export const BOSS_EVERY = 5;
export const OFFER_SIZE = 3;
export const MAX_FLOOR = 999;

// ---------- The floor ----------
export const COLS = 5;
export const ROWS = 6;
export const CELLS = COLS * ROWS;
export const colOf = (i: number): number => i % COLS;
export const rowOf = (i: number): number => Math.floor(i / COLS);
/** The blocks sharing a side with `i`. */
export const sides = (i: number): number[] => {
  const out: number[] = [];
  if (i >= COLS) out.push(i - COLS);
  if (i + COLS < CELLS) out.push(i + COLS);
  if (colOf(i) > 0) out.push(i - 1);
  if (colOf(i) < COLS - 1) out.push(i + 1);
  return out;
};
/** Steps between two blocks, corners counting as one. */
export const distance = (a: number, b: number): number =>
  Math.max(Math.abs(colOf(a) - colOf(b)), Math.abs(rowOf(a) - rowOf(b)));
/** What a stick of dynamite reaches: the 3 x 3 around it, and with more powder one further along each side. */
export const blastArea = (i: number, big: boolean): number[] => {
  const out: number[] = [];
  for (let j = 0; j < CELLS; j++) {
    const dc = Math.abs(colOf(j) - colOf(i));
    const dr = Math.abs(rowOf(j) - rowOf(i));
    if (j !== i && (Math.max(dc, dr) <= 1 || (big && dc + dr === 2))) out.push(j);
  }
  return out;
};

export const isBossFloor = (floor: number): boolean => floor > 0 && floor % BOSS_EVERY === 0;
/** Share of hard rock and of stone on a floor; the rest is soil. */
export const rockShare = (floor: number): number => Math.min(0.3, Math.max(0, (floor - 1) * 0.04));
export const stoneShare = (floor: number): number => Math.min(0.46, 0.22 + floor * 0.03);

// ---------- Swings ----------
export const START_SWINGS = 24;
/** Fresh air: going down a floor gives a few back. */
export const DESCEND_SWINGS = 3;
export const FLASK_SWINGS = 4;
export const BOSS_SWINGS = 5;
export const WIND_SWINGS = 8;
export const GAS_SWINGS = 2;
export const TIMBER_SWINGS = 6;
export const DAREDEVIL_SWINGS = 6;
export const ROPE_SWINGS = 5;
export const PENDULUM_SWINGS = 2;
export const CLOCKWORK_SWINGS = 3;
export const DEMOLITION_SWINGS = 2;

// ---------- Power Swings (two hits in one) ----------
export const POWER_BASE = 0.05;
export const PICKS_STEP = 0.06;
export const WHETSTONE_POWER = 0.15;

// ---------- What shows through ----------
export const SIGHT = { coins: 0.4, ore: 0.45, gem: 0.45, gas: 0.6 } as const;
export const LAMP_STEP = 0.1;
export const TALLOW_SIGHT = 0.35;
/** From this lamp level the stairs' cold air is felt from two blocks away. */
export const LAMP_DRAUGHT = 4;

// ---------- Chains and veins ----------
export const CHAIN_STEP = 0.15;
export const CHAIN_CAP = 5;
/** Breaking the last block of a vein pays this share of the whole vein again. */
export const VEIN_BONUS = 0.5;

// ---------- Bosses: every fifth floor, each with its own trick, in turn ----------
export const BOSSES: ReadonlyArray<{ id: DigBossId; name: string; text: string }> = [
  { id: 'drifter', name: 'The Drifter', text: 'Hit the glowing spot: triple damage.' },
  { id: 'shell', name: 'The Iron Shell', text: 'Crack a plate, then hit it again: triple damage.' },
  { id: 'tremor', name: 'The Tremor', text: 'Every third swing it drops rubble. Dynamite hurts it.' },
  { id: 'eye', name: 'The Star Eye', text: 'Strike while the eye is open: triple damage.' },
];
export const bossFor = (floor: number) =>
  isBossFloor(floor) ? BOSSES[(floor / BOSS_EVERY - 1) % BOSSES.length]! : null;
/** The creature fills the middle of the floor: three blocks wide, three tall. */
export const BOSS_CELLS: readonly number[] = [11, 12, 13, 16, 17, 18, 21, 22, 23];
export const BOSS_HEART = 17;
export const bossHp = (floor: number): number => Math.min(72, 20 + 8 * (floor / BOSS_EVERY - 1));
export const BOSS_HIT = 2;
export const BOSS_STRONG = 3;
export const BOSS_BLAST = 7;
export const QUAKE_EVERY = 3;
/** The others strike on every fourth swing after there is a way to them. */
export const ATTACK_EVERY = 4;
/** The part that stops the blow is marked this many swings ahead. */
export const ATTACK_SHOW = 2;
/** What stopping a blow pays, in gems, and what the Star Eye's glare burns, in swings. */
export const COUNTER_GEMS = 1;
export const GLARE_SWINGS = 2;
export const THREATS: Record<DigBossId, string> = {
  drifter: 'buries your holes', shell: 'mends its plates', tremor: 'drops rubble', eye: 'burns 2 swings',
};
/** The mine cart stops under each boss once it has been beaten. */
export const CART_FLOORS: readonly number[] = [6, 11, 16];
/** The first stop opens after this many wins on the floor above it: the same climb is then known well enough. */
export const CART_WINS = 3;

// ---------- Haul ----------
/**
 * Coins of one floor in ordinary cracks at the current place; each find on it pays a share of this. It
 * rises gently and then stays put: depth pays by adding floors (and milestones), not by multiplying them.
 */
export const floorCracks = (floor: number): number =>
  isBossFloor(floor) ? 1.6 : Math.min(1.2, 0.75 + 0.05 * (floor - 1));
/**
 * Floor coins are counted in the player's own recent average crack (Perfects, streaks, fever and rare finds
 * included), so the dig follows the player's own pace. A dig takes a minute in which no rock is cracked,
 * so it pays well over the cracks missed.
 */
export const DIG_PAY = 8.8;
// The average is kept in plain Good common cracks, so it follows upgrades and places at once.
export const CRACK_AVG_START = 4;
export const CRACK_AVG_WINDOW = 100;
/** A Gold Fever counts as this many cracks in the average: about the time it takes. */
export const FEVER_CRACKS = 4;
/** One freak rock cannot move the average by more than this. */
export const CRACK_SAMPLE_CAP = 90;
/** Shares of a floor's coins. */
export const COIN_SHARE = 0.13;
export const CRYSTAL_SHARE = 0.12;
export const VEIN_SHARE = 0.02; // Golden Vein, per block broken
export const BOSS_SHARE = 0.6;
/** Digging is work too: a floor gives the artisan XP of the few cracks it takes the time of. */
export const XP_PER_CRACK = 46;
export const floorXp = (floor: number): number => Math.round(XP_PER_CRACK * floorCracks(floor));
export const floorOre = (floor: number): number => (2 + Math.floor(floor / 2)) * (isBossFloor(floor) ? 2 : 1);
/** Ore from one ore block. */
export const blockOre = (floor: number): number => 1 + Math.floor(floor / 3);
/** Gems come mostly from bosses: 2 at floor 5, 4 at floor 10, up to 10. A rare gem block holds 1 or more. */
export const floorGems = (floor: number): number => (isBossFloor(floor) ? Math.min(10, (2 * floor) / BOSS_EVERY) : 0);
export const blockGems = (floor: number): number => 1 + Math.floor(floor / 10);
export const emptyHaul = (): DigHaul => ({ coins: 0, gems: 0, ore: 0 });

// ---------- Relics ----------
export const RELICS: readonly RelicDef[] = [
  { id: 'whetstone', name: 'Whetstone', rarity: 'COMMON', text: 'Power Swings happen much more often.' },
  { id: 'tallow', name: 'Tallow Wick', rarity: 'COMMON', text: 'Far more blocks show what they hide.' },
  { id: 'sieve', name: 'Ore Sieve', rarity: 'COMMON', text: 'Ore blocks give 50% more ore.' },
  { id: 'purse', name: "Prospector's Purse", rarity: 'COMMON', text: '25% more coins from everything you dig.' },
  { id: 'timber', name: 'Timber Brace', rarity: 'COMMON', text: 'Gain 6 swings right now.' },
  { id: 'pendulum', name: 'Brass Pendulum', rarity: 'COMMON', text: 'Going down a floor gives 2 more swings.' },
  { id: 'flint', name: 'Flint Spark', rarity: 'COMMON', text: 'Your first swing on each floor smashes any block.' },
  { id: 'echo', name: 'Echo Stone', rarity: 'RARE', text: 'Chains pay twice as much.' },
  { id: 'resin', name: 'Amber Resin', rarity: 'RARE', text: 'Breaking hard rock gives back a swing.' },
  { id: 'gemnose', name: 'Gem Nose', rarity: 'RARE', text: 'Every gem block shows, and holds one more gem.' },
  { id: 'wind', name: 'Second Wind', rarity: 'RARE', text: 'The first time your swings run out, get 8 more.' },
  { id: 'lens', name: "Geologist's Lens", rarity: 'RARE', text: "Feel the stairs' cold air from two blocks away." },
  { id: 'powder', name: 'Blast Powder', rarity: 'RARE', text: 'Dynamite reaches further.' },
  { id: 'lodestone', name: 'Lodestone', rarity: 'RARE', text: '8% more coins for every relic you carry.' },
  { id: 'fang', name: 'Dragon Fang', rarity: 'EPIC', text: 'Every third swing is a sure Power Swing.' },
  { id: 'daredevil', name: 'Daredevil Charm', rarity: 'EPIC', text: '60% more coins and ore, but lose 6 swings.' },
  { id: 'vein', name: 'Golden Vein', rarity: 'EPIC', text: 'Every block you break drops a few coins.' },
];
export const RELIC_IDS: ReadonlySet<RelicId> = new Set(RELICS.map((r) => r.id));
export const RARITY_WEIGHT = { COMMON: 60, RARE: 30, EPIC: 10 } as const;

/** Pairs of relics that do something more when carried together. */
export interface ComboDef {
  id: 'demolition' | 'pockets' | 'safety' | 'clockwork';
  name: string;
  text: string;
  relics: [RelicId, RelicId];
}
export const COMBOS: readonly ComboDef[] = [
  { id: 'demolition', name: 'Demolition', text: 'Each dynamite gives back 2 swings.', relics: ['powder', 'echo'] },
  { id: 'pockets', name: 'Deep Pockets', text: 'Bosses give double gems.', relics: ['purse', 'sieve'] },
  { id: 'safety', name: 'Safety First', text: 'A cave-in keeps 25% more of the haul.', relics: ['timber', 'resin'] },
  { id: 'clockwork', name: 'Clockwork', text: 'Going down a floor gives 3 more swings.', relics: ['pendulum', 'lens'] },
];
export const comboActive = (c: ComboDef, relics: readonly RelicId[]): boolean => c.relics.every((r) => relics.includes(r));

// ---------- Gear ----------
export const GEAR: readonly GearDef[] = [
  { id: 'picks', name: 'Picks', text: 'More Power Swings: two hits in one.', maxLevel: 6 },
  { id: 'lamp', name: 'Lamp', text: 'See more of what hides in the rock.', maxLevel: 5 },
  { id: 'satchel', name: 'Satchel', text: 'Keep 10% more of the haul in a cave-in.', maxLevel: 5 },
  { id: 'rope', name: 'Rope', text: '+5 swings for every dig.', maxLevel: 3 },
  { id: 'assay', name: 'Assay Scales', text: '+2% coins from digging, every level.', maxLevel: 999, repeatable: true },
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
  coins?: number; // extra share of dig coins
  chain?: number; // extra share of chain bonuses
  power?: number; // extra chance of a Power Swing
  luck?: number; // extra weight of rare relics
  swings?: number; // extra swings per dig
  guard?: boolean; // gas costs nothing
  bore?: boolean; // a fresh hard rock takes two hits at once
  sear?: number; // extra share of boss damage
}
export const DIG_PERKS: Record<EquippedHammer, DigPerk> = {
  standard: { name: 'Trusty', text: 'No perk below. Special hammers each have one.' },
  magnet: { name: 'Lodestone Head', text: '15% more coins from digging.', coins: 0.15 },
  guard: { name: 'Guard', text: 'Gas pockets cost you no swings.', guard: true },
  fever: { name: 'Hot Streak', text: 'Chains pay 50% more.', chain: 0.5 },
  prism: { name: 'Keen Edge', text: 'More Power Swings.', power: 0.12 },
  lucky: { name: 'Relic Sense', text: 'Rare relics are offered more often.', luck: 0.8 },
  cosmic: { name: 'Cosmic Reach', text: '3 extra swings and 10% more coins.', coins: 0.1, swings: 3 },
  drill: { name: 'Bore', text: 'The first hit on hard rock counts twice.', bore: true },
  ember: { name: 'Searing', text: 'Bosses take 50% more damage.', sear: 0.5 },
  starfall: { name: 'Falling Star', text: '5 extra swings and 10% more coins.', swings: 5, coins: 0.1 },
};
