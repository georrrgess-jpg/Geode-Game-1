/**
 * Every buddy that has been built, found by itself: src/buddy/cast/<id>.ts with a BuddyModule as its
 * default export. A buddy without a module is simply not here, and not in the eggs yet. No pictures in
 * this file, so that rules and saves may read it; drawing is in ./draw.ts.
 */
import type { BuddyModule } from './types';

// Playwright reads saves and rewards through plain Node, which has no glob: there the list is simply empty.
let found: Record<string, BuddyModule> = {};
try {
  found = import.meta.glob<BuddyModule>(['./cast/*.ts', '!./cast/index.ts', '!./cast/_*.ts', '!./cast/*.meta.ts'], {
    eager: true, import: 'default',
  });
} catch {
  // not built by Vite
}

export const CAST: Readonly<Record<string, BuddyModule>> = Object.fromEntries(Object.values(found).map((m) => [m.id, m]));
const ids: ReadonlySet<string> = new Set(Object.keys(CAST));

export const castIds = (): ReadonlySet<string> => ids;
export const buddyModule = (id: string): BuddyModule | undefined => CAST[id];
