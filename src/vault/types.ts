/** The Treasure Vault: hammer skins won with keys that are only ever earned by playing. */

export type SkinRarity = 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY' | 'CELESTIAL';

export const SKIN_RARITIES: readonly SkinRarity[] = ['COMMON', 'RARE', 'EPIC', 'LEGENDARY', 'CELESTIAL'];

export const SKIN_RARITY: Record<SkinRarity, { label: string; color: string; glow: string; odds: number }> = {
  COMMON: { label: 'Common', color: '#cfd6de', glow: '#ffffff', odds: 0.55 },
  RARE: { label: 'Rare', color: '#2fa8ff', glow: '#9fdcff', odds: 0.29 },
  EPIC: { label: 'Epic', color: '#c04dff', glow: '#eab8ff', odds: 0.12 },
  LEGENDARY: { label: 'Legendary', color: '#ffa619', glow: '#ffe08a', odds: 0.035 },
  /** Drawn iridescent; `color` is the fallback where only one colour fits. */
  CELESTIAL: { label: 'Celestial', color: '#ff5fa8', glow: '#aefcff', odds: 0.005 },
};

/** Guarantees: a skin of this rarity or better arrives within this many opens. */
export const PITY = { EPIC: 10, LEGENDARY: 40, CELESTIAL: 200 } as const;

/** Duplicates turn into gilding dust, which crafts any missing skin. */
export const DUPLICATE_DUST: Record<SkinRarity, number> = { COMMON: 5, RARE: 15, EPIC: 50, LEGENDARY: 200, CELESTIAL: 1000 };
export const CRAFT_COST: Record<SkinRarity, number> = { COMMON: 50, RARE: 150, EPIC: 500, LEGENDARY: 2000, CELESTIAL: 8000 };

export interface SkinDef {
  id: string;
  name: string;
  rarity: SkinRarity;
  blurb: string;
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
  opens: number;
  dust: number;
  /** Cracks counted toward the next key. */
  crackMeter: number;
  /** Local date (YYYY-MM-DD) on which the wanted crystal was last found. */
  wantedClaimed: string;
}

export interface OpenResult {
  skinId: string;
  rarity: SkinRarity;
  duplicate: boolean;
  dust: number;
}

export interface VaultView {
  unlocked: boolean;
  keys: number;
  dust: number;
  worn: string | null;
  owned: Readonly<Record<string, number>>;
  opens: number;
  /** Opens left until each guarantee, 1 = the next one. */
  pity: { epic: number; legendary: number; celestial: number };
  crackMeter: { have: number; need: number };
  /** Today's wanted crystal: finding it pays keys once a day. */
  wanted: { crystalId: string; done: boolean; keys: number } | null;
}

export interface VaultController {
  view(): VaultView;
  /** The outcome is decided and saved here, before any animation plays. Null if too few keys. */
  open(count: 1 | 10): OpenResult[] | null;
  wear(id: string | null): boolean;
  craft(id: string): boolean;
}
