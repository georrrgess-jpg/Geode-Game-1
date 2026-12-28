import { SKIN_MODULES } from './skins';
import { SKIN_RARITIES, type SkinDef } from './types';

const place = (order: number | undefined): number => order ?? Number.MAX_SAFE_INTEGER;

/**
 * Every skin: by rarity, then by the `order` in its file, then by id. Ids are saved and used as art
 * file names: never rename one. An open picks by position within a rarity, so never change an `order` either.
 */
export const SKINS: readonly SkinDef[] = Object.values(SKIN_MODULES)
  .map((m) => m.def)
  .sort((a, b) =>
    SKIN_RARITIES.indexOf(a.rarity) - SKIN_RARITIES.indexOf(b.rarity)
    || place(a.order) - place(b.order)
    || (a.id < b.id ? -1 : 1));

const byId = new Map(SKINS.map((s) => [s.id, s]));
export const skinById = (id: string): SkinDef | undefined => byId.get(id);
