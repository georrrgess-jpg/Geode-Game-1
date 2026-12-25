/** Content tables (Appendix A of the design spec). Owned by the lead orchestrator. */
import type {
  CrystalDef, CrystalShape, GeodeTierDef, HammerDef, HammerId, Rarity, Silhouette, WorkshopEraDef,
} from '../shared/types';

type CrystalRow = [name: string, color: string, color2: string, shape: CrystalShape];

const SLOT_RARITY: Rarity[] = ['COMMON', 'COMMON', 'RARE', 'RARE', 'EPIC', 'MYTHIC'];

const TIER_ROWS: Array<{
  name: string; place: string; unlockCost: number; baseValue: number; shell: string; accent: string;
  silhouette: Silhouette; crystals: CrystalRow[];
}> = [
  {
    name: 'River Pebble', place: 'Riverbank', unlockCost: 0, baseValue: 10, shell: '#9CA3AF', accent: '#E5E7EB', silhouette: 'pebble',
    crystals: [
      ['Chalk Quartz', '#E8E6E1', '#FFFFFF', 'point'],
      ['Pebble Agate', '#B98E6B', '#F2D9B8', 'nugget'],
      ['Milky Opal', '#D9ECF2', '#FFD6EC', 'orb'],
      ['Honey Calcite', '#F5B942', '#FFE6A3', 'cluster'],
      ['Dew Prism', '#8FE3F0', '#E6FDFF', 'prism'],
      ['Dawn Star', '#FFC46B', '#FF8FB1', 'star'],
    ],
  },
  {
    name: 'Basalt Cobble', place: 'Basalt Cliffs', unlockCost: 60_000, baseValue: 30, shell: '#475569', accent: '#F59E0B', silhouette: 'cobble',
    crystals: [
      ['Smoky Quartz', '#8D7B74', '#D8C8BD', 'point'],
      ['Golden Citrine', '#F7C325', '#FFF0A8', 'cluster'],
      ['Amber Shard', '#E8871E', '#FFCB6B', 'shard'],
      ['Tiger Eye', '#B9711A', '#F4C35A', 'nugget'],
      ['Sun Topaz', '#FF9F1C', '#FFE07A', 'prism'],
      ['Solar Crown', '#FFD000', '#FF6B1A', 'crown'],
    ],
  },
  {
    name: 'Sunlit Sandstone', place: 'Sandstone Canyon', unlockCost: 800_000, baseValue: 80, shell: '#D97706', accent: '#10B981', silhouette: 'sandstone',
    crystals: [
      ['Desert Rose', '#E89B8B', '#FFD3C4', 'cluster'],
      ['Moss Jasper', '#6E8B3D', '#B7CF7A', 'nugget'],
      ['Jade Leaf', '#2FBF7E', '#B5F5D4', 'leaf'],
      ['Mint Beryl', '#6FE7C0', '#DFFFF3', 'prism'],
      ['Emerald Spire', '#0FA968', '#7CF2B4', 'needle'],
      ['Oasis Heart', '#10C9B0', '#C8FFF2', 'heart'],
    ],
  },
  {
    name: 'Deep Amethyst', place: 'Amethyst Grotto', unlockCost: 16_000_000, baseValue: 200, shell: '#3B2F4A', accent: '#D946EF', silhouette: 'slate',
    crystals: [
      ['Plum Quartz', '#8E4A8E', '#D9A3D9', 'point'],
      ['Lilac Cluster', '#B99BF0', '#EBDFFF', 'cluster'],
      ['Royal Amethyst', '#7B2FD1', '#C89BFF', 'shard'],
      ['Orchid Prism', '#D955D0', '#FFC2F4', 'prism'],
      ['Violet Geode', '#9D3BEA', '#F0ABFC', 'orb'],
      ['Dusk Sovereign', '#6D28D9', '#FF7AD9', 'crown'],
    ],
  },
  {
    name: 'Frost Geode', place: 'Frozen Cavern', unlockCost: 160_000_000, baseValue: 500, shell: '#334155', accent: '#00E5FF', silhouette: 'frost',
    crystals: [
      ['Ice Shard', '#BDEBFF', '#FFFFFF', 'shard'],
      ['Glacier Quartz', '#8AD0E8', '#E0F8FF', 'point'],
      ['Cryo Sapphire', '#2E7BF6', '#9CD2FF', 'prism'],
      ['Boreal Opal', '#5CF2D6', '#B69CFF', 'orb'],
      ['Diamond Needle', '#E4F7FF', '#7FE9FF', 'needle'],
      ['Arctic Nova', '#00E5FF', '#F0FDFF', 'star'],
    ],
  },
  {
    name: 'Obsidian Magma', place: 'Magma Rift', unlockCost: 1_200_000_000, baseValue: 1_500, shell: '#18181B', accent: '#F97316', silhouette: 'obsidian',
    crystals: [
      ['Charred Glass', '#4B4453', '#FF9A5A', 'shard'],
      ['Ember Flint', '#C2501F', '#FFB36B', 'nugget'],
      ['Magma Garnet', '#B3122F', '#FF6B6B', 'cluster'],
      ['Phoenix Ruby', '#E0115F', '#FFA07A', 'prism'],
      ['Lava Heart', '#FF4D00', '#FFD23F', 'heart'],
      ['Infernal Core', '#FF2A00', '#FFF07A', 'orb'],
    ],
  },
  {
    name: 'Gilded Royal', place: 'Royal Vault', unlockCost: 20_000_000_000, baseValue: 4_000, shell: '#44403C', accent: '#FACC15', silhouette: 'royal',
    crystals: [
      ['Gilt Calcite', '#EBC85E', '#FFF3BF', 'cluster'],
      ['Pearl Drop', '#F4ECE3', '#FFD9E8', 'drop'],
      ['Imperial Topaz', '#FF8A3D', '#FFD59E', 'prism'],
      ['Crown Sapphire', '#2547D0', '#8FB0FF', 'crown'],
      ['Starlight Opal', '#C9E9FF', '#FFC9F1', 'star'],
      ['Sovereign Prism', '#FFD700', '#8B5CF6', 'prism'],
    ],
  },
  {
    name: 'Cosmic Meteor', place: 'Meteor Crater', unlockCost: 600_000_000_000, baseValue: 10_000, shell: '#1E1B4B', accent: '#A855F7', silhouette: 'meteor',
    crystals: [
      ['Dust Fragment', '#9A8FB8', '#E5DCFF', 'nugget'],
      ['Moon Quartz', '#DCE3F5', '#FFFFFF', 'point'],
      ['Nebula Shard', '#E05BD6', '#6FD3FF', 'shard'],
      ['Pulsar Crystal', '#3DF5FF', '#FF4FD8', 'needle'],
      ['Void Diamond', '#3B1D8F', '#B78CFF', 'prism'],
      ['Galaxy Soul', '#7C3AED', '#22D3EE', 'star'],
    ],
  },
  {
    name: 'Tidal Coral', place: 'Coral Lagoon', unlockCost: 2_500_000_000_000, baseValue: 20_000, shell: '#0E6E7A', accent: '#FF7A66', silhouette: 'coral',
    crystals: [
      ['Sea Glass', '#7FD6C2', '#E6FFF8', 'shard'],
      ['Shell Agate', '#F3C9B0', '#FFF1E4', 'nugget'],
      ['Coral Branch', '#FF6F61', '#FFC2B0', 'cluster'],
      ['Lagoon Aquamarine', '#2EC4D6', '#C8F7FF', 'prism'],
      ['Pearl Moon', '#F6F1FF', '#BFE9FF', 'orb'],
      ['Tide Queen', '#12B5A6', '#FFD36E', 'crown'],
    ],
  },
];

const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

export const CRYSTALS: CrystalDef[] = TIER_ROWS.flatMap((row, t) =>
  row.crystals.map(([name, color, color2, shape], slot) => ({
    id: slug(name),
    name,
    tier: t + 1,
    slot,
    rarity: SLOT_RARITY[slot]!,
    color,
    color2,
    shape,
  })),
);

export const TIERS: GeodeTierDef[] = TIER_ROWS.map((row, t) => ({
  tier: t + 1,
  name: row.name,
  place: row.place,
  unlockCost: row.unlockCost,
  baseValue: row.baseValue,
  shell: row.shell,
  accent: row.accent,
  silhouette: row.silhouette,
  crystalIds: row.crystals.map((c) => slug(c[0])),
}));

export const MAX_TIER = TIERS.length;

const crystalById = new Map(CRYSTALS.map((c) => [c.id, c]));
export const getCrystal = (id: string): CrystalDef => crystalById.get(id) ?? CRYSTALS[0]!;
export const getTier = (tier: number): GeodeTierDef =>
  TIERS[Math.min(MAX_TIER, Math.max(1, Math.round(tier))) - 1]!;

export const HAMMERS: HammerDef[] = [
  { id: 'magnet', name: 'Magnet Mallet', gemCost: 250, perk: '+25% coins from every crack', accent: '#3B82F6' },
  { id: 'guard', name: 'Streak-Guard Hammer', gemCost: 600, perk: 'Saves a broken streak once every 20s', accent: '#10B981' },
  { id: 'fever', name: 'Fever Crusher', gemCost: 1200, perk: 'Gold Fever every 15 cracks, not 20', accent: '#F59E0B' },
  { id: 'prism', name: 'Prism Cutter', gemCost: 2000, perk: '35% wider Jackpot core, +1 gem per Jackpot', accent: '#EC4899' },
  { id: 'lucky', name: 'Lucky Gavel', gemCost: 3000, perk: '+20% more rare geodes', accent: '#8B5CF6' },
  { id: 'cosmic', name: 'Cosmic Breaker', gemCost: 5500, perk: '+50% coins and 20% wider Perfect zone', accent: '#00E5FF' },
];

/** Earned in the Deep Dig, never bought: each is granted at its floor. */
export const DIG_HAMMER_DEFS: HammerDef[] = [
  { id: 'drill', name: 'Depth Drill', gemCost: Infinity, digFloor: 5, perk: '+30% coins, geode chests fill 10 cracks sooner', accent: '#FF9A1A' },
  { id: 'ember', name: 'Ember Maul', gemCost: Infinity, digFloor: 10, perk: '+40% coins, Gold Fever burns 4s longer', accent: '#FF5A2A' },
  { id: 'starfall', name: 'Starfall', gemCost: Infinity, digFloor: 15, perk: '+70% coins and twice as many golden geodes', accent: '#9CB8FF' },
];

/** Gem shop hammers, then the Deep Dig ones. */
export const ALL_HAMMERS: HammerDef[] = [...HAMMERS, ...DIG_HAMMER_DEFS];

export const getHammer = (id: HammerId): HammerDef => ALL_HAMMERS.find((h) => h.id === id)!;

export const ERAS: WorkshopEraDef[] = [
  { index: 0, name: 'Splintered Crate', minLevel: 1, maxLevel: 3, blurb: 'Rough pine planks under a single warm bulb.' },
  { index: 1, name: 'Oak Workbench', minLevel: 4, maxLevel: 7, blurb: 'Polished oak with a few trusty tools.' },
  { index: 2, name: 'Brass Pegboard', minLevel: 8, maxLevel: 12, blurb: 'A desk lamp, a brass rule and tools on the wall.' },
  { index: 3, name: 'Velvet Jeweler Mat', minLevel: 13, maxLevel: 18, blurb: 'Crimson and teal velvet trimmed in gold.' },
  { index: 4, name: 'Sunlit Conservatory', minLevel: 19, maxLevel: 24, blurb: 'An arched skylight, green leaves and long sunbeams.' },
  { index: 5, name: 'Crystal Grand Hall', minLevel: 25, maxLevel: Infinity, blurb: 'Prism chandeliers scatter rainbows across the floor.' },
];
