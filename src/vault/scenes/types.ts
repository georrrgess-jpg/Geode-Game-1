/** What an opening scene is given and gives back. One module per rarity: ./<rarity>.ts, lower case, default export. */
import type { UiSound } from '../../shared/types';
import type { SkinModule } from '../skins/_kit';
import type { SkinRarity } from '../types';

/** The parts of a stage that vault scenes and hatching scenes share. */
export interface SceneBase {
  ctx: CanvasRenderingContext2D;
  /** CSS px. */
  w: number;
  h: number;
  /** For the few pieces that are better as elements; emptied when the scene goes. */
  dom: HTMLElement;
  /** Reduced motion: cross-fades only. */
  reduced: boolean;
  /** A slow phone: fewer particles, no second layer of light. */
  lean: boolean;
  /** A picture named in `assets`, or null when it could not be had. */
  sprite(name: string): CanvasImageSource | null;
  /** White over the whole screen. Clamped to 0.35 and to fades of 200 ms, whatever is asked for. */
  light(alpha: number): void;
  sound(kind: UiSound): void;
  buzz(ms: number | number[]): void;
}

export interface SceneStage extends SceneBase {
  skin: { id: string; module: SkinModule; draw(x: number, y: number, size: number, t: number): void };
}

export interface ScenePlayer {
  /** Draw the scene at `t` seconds; `dt` since the last frame. */
  frame(t: number, dt: number): void;
  /** Skipped: go to the last picture at once. */
  finish(): void;
  dispose(): void;
}

export interface VaultScene {
  rarity: SkinRarity;
  /** Length, and when the skin itself appears. */
  seconds: number;
  skinAt: number;
  /** Sprite names to have decoded before it starts. At most six large ones. */
  assets: readonly string[];
  /** Everything it needs is made here, before the first frame: no canvas is made afterwards. */
  build(s: SceneStage): ScenePlayer;
}
