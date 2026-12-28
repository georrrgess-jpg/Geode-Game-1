/** Every skin's measures by id, for the swing (render/hammerSwing.ts). They live in skins/<id>.meta.ts. */
import type { SkinMeta } from './skins/_kit';

export type { Box, SkinMeta } from './skins/_kit';

/** The swing has never read the measures of these and gives them a plain hammer's room. Kept, so they swing as they did. */
const PLAIN_ROOM = new Set(['worldtree', 'sunscarab', 'dragonfly', 'boombox', 'rubberduck', 'rocketfist', 'titanfist']);

export const SKIN_META: Readonly<Record<string, SkinMeta>> = Object.fromEntries(
  Object.entries(import.meta.glob<SkinMeta>('./skins/*.meta.ts', { eager: true, import: 'default' }))
    .map(([file, meta]) => [file.slice('./skins/'.length, -'.meta.ts'.length), meta] as const)
    .filter(([id]) => !PLAIN_ROOM.has(id)),
);
