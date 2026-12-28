/** The Treasure Vault: hammer skins won with keys that are only ever earned by playing. */

export type SkinRarity = 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY' | 'CELESTIAL' | 'PRIMORDIAL';

export const SKIN_RARITIES: readonly SkinRarity[] = ['COMMON', 'RARE', 'EPIC', 'LEGENDARY', 'CELESTIAL', 'PRIMORDIAL'];

export const SKIN_RARITY: Record<SkinRarity, { label: string; color: string; glow: string; odds: number }> = {
  COMMON: { label: 'Common', color: '#b9afa3', glow: '#f1eadf', odds: 0.5 },
  RARE: { label: 'Rare', color: '#3f9dff', glow: '#bde3ff', odds: 0.31 },
  EPIC: { label: 'Epic', color: '#b05cf5', glow: '#ebcbff', odds: 0.14 },
  LEGENDARY: { label: 'Legendary', color: '#ffb62e', glow: '#fff0b4', odds: 0.042 },
  CELESTIAL: { label: 'Celestial', color: '#7fe6ff', glow: '#ffffff', odds: 0.007 },
  PRIMORDIAL: { label: 'Primordial', color: '#ff4a3d', glow: '#ffe9a6', odds: 0.001 },
};

/** Guarantees: a skin of this rarity or better arrives within this many opens. */
export const PITY = { EPIC: 10, LEGENDARY: 40, CELESTIAL: 150, PRIMORDIAL: 600 } as const;

/** Duplicates turn into gilding dust, which crafts any missing skin. */
export const DUPLICATE_DUST: Record<SkinRarity, number> = {
  COMMON: 10, RARE: 25, EPIC: 80, LEGENDARY: 350, CELESTIAL: 1600, PRIMORDIAL: 6000,
};
export const CRAFT_COST: Record<SkinRarity, number> = {
  COMMON: 50, RARE: 120, EPIC: 400, LEGENDARY: 1600, CELESTIAL: 6000, PRIMORDIAL: 20000,
};

export interface SkinDef {
  id: string;
  name: string;
  rarity: SkinRarity;
  blurb: string;
  /** Where it comes from. Only vault skins (the default) are in the vault's pool and odds. */
  source?: 'vault' | 'pass' | 'titan';
}

export interface VaultSave {
  keys: number;
  /** skin id -> times won */
  owned: Record<string, number>;
  /** The skin on the hammer, or null for the hammer's own look. */
  worn: string | null;
  sinceEpic: number;
  sinceLegendary: number;
  sinceCelestial: number;
  sincePrimordial: number;
  opens: number;
  dust: number;
  /** Cracks counted toward the next key. */
  crackMeter: number;
  /** Local date (YYYY-MM-DD) on which the wanted crystal was last found. */
  wantedClaimed: string;
  // Running totals. They only ever grow, so two copies of a save merge without paying anything twice:
  // keys = keysEarned - keysSpent, dust = dustEarned - dustSpent.
  keysEarned: number;
  keysSpent: number;
  dustEarned: number;
  dustSpent: number;
  /** Fixes the outcome of open number n, so a reload can never roll it again. 0 until first needed. */
  seed: number;
  /** The welcome keys have been handed over. */
  gifted: boolean;
  /** The wanted crystal pinned for `wantedDay`. */
  wantedDay: string;
  wantedId: string;
  /** The last opening's finds until they have been shown, so a reload mid-show can still tell them. */
  unseen: OpenResult[];
  // ---- v8 ----
  /** Skins the player marked with a heart, in the order they were marked. */
  favourites: string[];
  /** The missing skin the player saves dust for. */
  pinned: string | null;
  /** Skins whose "new" mark has been looked at. */
  seen: string[];
  /** Stars each skin had when version 8 first loaded the save: no later rule may show fewer. */
  starFloor: Record<string, number>;
  /** Places whose full Radiant row has paid its keys. Here with the keys, so two copies of a save merge without paying again. */
  radiantRowPaid: number[];
  /** Local date of the last Deep Dig boss, and how many were beaten that day. */
  bossDay: string;
  bossCount: number;
}

export interface OpenResult {
  skinId: string;
  rarity: SkinRarity;
  duplicate: boolean;
  dust: number;
}

export interface SkinOdds {
  rarity: SkinRarity;
  chance: number;
  total: number;
  have: number;
}

export interface VaultView {
  unlocked: boolean;
  keys: number;
  dust: number;
  worn: string | null;
  owned: Readonly<Record<string, number>>;
  opens: number;
  /** Opens left until each guarantee, 1 = the next one. */
  pity: Record<'epic' | 'legendary' | 'celestial' | 'primordial', number>;
  /** The chance of each rarity, guarantees aside, and how much of it is owned. A rarity without skins is left out. */
  odds: SkinOdds[];
  favourites: readonly string[];
  pinned: string | null;
  seen: readonly string[];
  starFloor: Readonly<Record<string, number>>;
  /** Deep Dig bosses that still pay a key today above floor BOSS_KEY_FLOOR. */
  bossKeysLeft: number;
  crackMeter: { have: number; need: number };
  /** Today's wanted crystal: finding it pays keys once a day. */
  wanted: { crystalId: string; done: boolean; keys: number } | null;
  /** The last opening's finds, if they were never shown. */
  unseen: OpenResult[];
}

/** Where a key came from. Keys are earned by playing and by nothing else. */
export type KeySource =
  | 'welcome' | 'cracks' | 'chest' | 'daily' | 'boss' | 'crystal' | 'shelf' | 'wanted'
  | 'titan' | 'radiant' | 'pass' | 'critter' | 'streak' | 'road';

/** Keys paid by each source; `cracks` once per CRACKS_PER_KEY. */
export const KEY_REWARD: Record<KeySource, number> = {
  welcome: 1, cracks: 1, chest: 1, daily: 1, boss: 1, crystal: 0, shelf: 2, wanted: 2,
  titan: 3, radiant: 3, pass: 1, critter: 1, streak: 1, road: 1,
};
export const CRACKS_PER_KEY = 60;
/** Deep Dig bosses that pay a key each day; from this floor down every one does. */
export const BOSS_KEYS_A_DAY = 3;
export const BOSS_KEY_FLOOR = 10;

/** Every way to earn a key, in the player's words: the one list all screens read. */
export const KEY_WAYS: ReadonlyArray<{ keys: number; text: string }> = [
  { keys: KEY_REWARD.cracks, text: `every ${CRACKS_PER_KEY} rocks you crack` },
  { keys: KEY_REWARD.chest, text: 'at least 1 geode chest in 4' },
  { keys: KEY_REWARD.titan, text: "a Titan's first stage, and 5 for the third" },
  { keys: KEY_REWARD.streak, text: 'a streak of 30' },
  { keys: KEY_REWARD.boss, text: `your first ${BOSS_KEYS_A_DAY} Deep Dig bosses each day` },
  { keys: KEY_REWARD.road, text: 'every second level' },
  { keys: KEY_REWARD.daily, text: 'the daily gift' },
  { keys: KEY_REWARD.wanted, text: "today's wanted crystal" },
  { keys: KEY_REWARD.shelf, text: 'a full shelf' },
  { keys: KEY_REWARD.radiant, text: 'a full Radiant row' },
];

export interface VaultController {
  view(): VaultView;
  /** The outcome is decided and saved here, before any animation plays. Null if too few keys. */
  open(count: 1 | 10): OpenResult[] | null;
  wear(id: string | null): boolean;
  craft(id: string): boolean;
  /** Mark or unmark a skin the player owns. True when it is a favourite afterwards. */
  favourite(id: string): boolean;
  /** The missing skin to save dust for, or null for none. */
  pin(id: string | null): void;
  /** The "new" mark on this skin has been looked at. */
  markSeen(id: string): void;
  /** The last opening's finds have been seen. */
  acknowledge(): void;
}
