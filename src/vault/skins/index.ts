/** Every skin, found by itself: a new file here with a SkinModule as its default export is a new skin. */
import type { SkinModule } from './_kit';

// Playwright reads saves and rewards through plain Node, which has no glob: there the list is simply empty.
let found: Record<string, SkinModule> = {};
try {
  found = import.meta.glob<SkinModule>(['./*.ts', '!./index.ts', '!./_*.ts', '!./*.meta.ts'], { eager: true, import: 'default' });
} catch {
  // not built by Vite
}

export const SKIN_MODULES: Readonly<Record<string, SkinModule>> = Object.fromEntries(Object.values(found).map((m) => [m.def.id, m]));

export const skinModule = (id: string): SkinModule | undefined => SKIN_MODULES[id];
