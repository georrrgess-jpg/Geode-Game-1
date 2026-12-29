/**
 * Every look there is beside the buddies' own, found by itself: ./<id>.ts with a BuddySkin as its default export; and
 * which one each buddy wears just now. The engine says what is worn (`wearLooks`); everything that draws a buddy asks
 * `buddyModule` in ../cast.ts, which answers with the worn look. No pictures in this file.
 */
import type { BuddyId } from '../roster';
import type { BuddySkin } from './types';

export type { BuddySkin, LookRarity, SkinFeat } from './types';

// Plain Node has no glob: there the list is simply empty.
let found: Record<string, BuddySkin> = {};
try {
  found = import.meta.glob<BuddySkin>(['./*.ts', '!./index.ts', '!./types.ts', '!./_*.ts', '!./*.meta.ts'], { eager: true, import: 'default' });
} catch {
  // not built by Vite
}

const RANK = ['EPIC', 'LEGENDARY', 'CELESTIAL', 'PRIMORDIAL'];
/** In order of rarity, then by id: the order never depends on who asks. */
export const BUDDY_SKINS: readonly BuddySkin[] = Object.values(found)
  .sort((a, b) => RANK.indexOf(a.rarity) - RANK.indexOf(b.rarity) || (a.id < b.id ? -1 : 1));
const byId = new Map(BUDDY_SKINS.map((s) => [s.id, s]));

export const buddySkin = (id: string): BuddySkin | undefined => byId.get(id);
export const skinsOf = (buddy: string): BuddySkin[] => BUDDY_SKINS.filter((s) => s.buddy === buddy);

export type Worn = Partial<Record<BuddyId, string>>;
let worn: Worn = {};
/** What everybody wears from now on. A look that is not in this build, or somebody else's, counts as none. */
export const wearLooks = (now: Worn): void => void (worn = now);

/** The look this buddy wears, or undefined for his own. */
export function wornLook(buddy: string): BuddySkin | undefined {
  const s = byId.get(worn[buddy as BuddyId] ?? '');
  return s?.buddy === buddy ? s : undefined;
}
/** The id his pictures go by: buddy/<look>_<part>. */
export const lookOf = (buddy: string): string => wornLook(buddy)?.id ?? buddy;
/** Whose look this is: a skin's buddy, or the buddy himself. */
export const wearerOf = (look: string): string => byId.get(look)?.buddy ?? look;
