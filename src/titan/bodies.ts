/** Every Titan's body, found by itself: src/titan/bodies/<id>.ts with a TitanBody as its default export. */
import type { TitanBody } from './bodyTypes';

// Playwright reads saves and rewards through plain Node, which has no glob: there the list is simply empty.
let found: Record<string, TitanBody> = {};
try {
  found = import.meta.glob<TitanBody>(['./bodies/*.ts', '!./bodies/index.ts', '!./bodies/_*.ts', '!./bodies/*.meta.ts'], {
    eager: true, import: 'default',
  });
} catch {
  // not built by Vite
}

export const BODIES: readonly TitanBody[] = Object.values(found).sort((a, b) => a.tier - b.tier);
const byTier = new Map(BODIES.map((b) => [b.tier, b]));

/** The Titan of a place, or null while nobody has built it. */
export const bodyFor = (tier: number): TitanBody | null => byTier.get(tier) ?? null;
