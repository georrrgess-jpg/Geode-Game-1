/**
 * The opening scenes, found by themselves: src/vault/scenes/<rarity>.ts, lower case, with a VaultScene
 * as its default export. A rarity without one borrows the nearest scene below it.
 */
import { SKIN_RARITIES, type SkinRarity } from '../types';
import type { VaultScene } from './types';

export type { SceneBase, ScenePlayer, SceneStage, Shell, VaultScene } from './types';

// Playwright reads saves and rewards through plain Node, which has no glob: there the list is simply empty.
let found: Record<string, VaultScene> = {};
try {
  found = import.meta.glob<VaultScene>(['./*.ts', '!./index.ts', '!./types.ts', '!./stage.ts', '!./roll.ts', '!./_*.ts', '!./*.meta.ts'], {
    eager: true, import: 'default',
  });
} catch {
  // not built by Vite
}
export const SCENES: readonly VaultScene[] = Object.values(found);

/** The scene to play, or null while there is none at or below this rarity. */
export function sceneFor(rarity: SkinRarity, scenes: readonly VaultScene[] = SCENES): VaultScene | null {
  for (let i = SKIN_RARITIES.indexOf(rarity); i >= 0; i--) {
    const scene = scenes.find((s) => s.rarity === SKIN_RARITIES[i]);
    if (scene) return scene;
  }
  return null;
}

/** The most white over the whole screen, and the shortest time from none to that much. */
const MOST_LIGHT = 0.35;
const FADE = 0.2;

export interface SafeLight {
  /** What a scene calls as `light`: asked for in every frame that wants light; a frame that does not ask lets it fade. */
  set(alpha: number): void;
  /** Once a frame, after the scene has drawn: the strength to paint now. */
  step(dt: number): number;
}

/** Keeps every scene within the light rules, whatever it asks for. */
export function safeLight(): SafeLight {
  let want = 0;
  let now = 0;
  return {
    set(alpha) {
      want = alpha > 0 ? Math.min(MOST_LIGHT, alpha) : 0;
    },
    step(dt) {
      const most = (MOST_LIGHT * Math.max(0, dt)) / FADE;
      now = want > now ? Math.min(want, now + most) : Math.max(want, now - most);
      want = 0;
      return now;
    },
  };
}
