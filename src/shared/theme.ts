/** Shared visual tokens used by both canvas art and DOM UI. Frozen contract. */
export const INK = '#2B1A14';
export const CREAM = '#FFF4DC';
export const PARCHMENT = '#F6E3BC';
export const COIN_GOLD = '#FFC93C';
export const COIN_DEEP = '#E8930C';
export const GEM_TEAL = '#2FE6C8';
export const GEM_DEEP = '#0E9F8E';
export const EMERALD = '#1FBF75';
export const EMBER = '#FF7A2F';

export const RARITY_COLOR = {
  COMMON: '#C9D3E3',
  RARE: '#4FB6FF',
  EPIC: '#C86BFF',
  MYTHIC: '#FFB020',
} as const;

export const RARITY_LABEL = {
  COMMON: 'Common',
  RARE: 'Rare',
  EPIC: 'Epic',
  MYTHIC: 'Mythic',
} as const;

export const FONT_DISPLAY = "'Lilita One', 'Nunito', 'Trebuchet MS', sans-serif";
export const FONT_BODY = "'Nunito', 'Trebuchet MS', sans-serif";

/** Canvas font shorthand helpers. */
export const displayFont = (px: number): string => `400 ${Math.round(px)}px ${FONT_DISPLAY}`;
export const bodyFont = (px: number, weight: 700 | 800 | 900 = 800): string =>
  `${weight} ${Math.round(px)}px ${FONT_BODY}`;

/** Built once: the HUD formats numbers every frame. */
const GROUPED = new Intl.NumberFormat('en-US');

/** 1234 -> "1,234", 25000 -> "25.0K", 3.2e6 -> "3.20M". Never longer than 6-7 characters. */
export function formatNum(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const v = Math.floor(Math.max(0, n));
  if (v < 10_000) return GROUPED.format(v);
  const units = ['K', 'M', 'B', 'T', 'Qa', 'Qi'];
  let x = v;
  let i = -1;
  while (x >= 1000 && i < units.length - 1) {
    x /= 1000;
    i++;
  }
  // Truncate (never round up) so a price never reads as affordable when it is not.
  const digits = x >= 100 ? 0 : x >= 10 ? 1 : 2;
  const f = 10 ** digits;
  return String(Math.floor(x * f + 1e-9) / f) + units[i]; // no trailing zeros: 22K, 1.5M
}
