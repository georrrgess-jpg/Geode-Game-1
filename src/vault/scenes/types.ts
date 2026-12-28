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
  readonly lean: boolean;
  /** A picture named in `assets`, or null when it could not be had. */
  sprite(name: string): CanvasImageSource | null;
  /** White over the whole screen. Clamped to 0.35 and to fades of 200 ms, whatever is asked for. */
  light(alpha: number): void;
  sound(kind: UiSound): void;
  buzz(ms: number | number[]): void;
}

export interface SceneStage extends SceneBase {
  skin: { id: string; module: SkinModule; draw(x: number, y: number, size: number, t: number): void };
  /** The middle of the geode as the roll leaves it, 200 design px wide. */
  x: number;
  y: number;
  /** CSS px in one design px: 1 on a phone of 390 by 745. Measure everything with it. */
  u: number;
  /** The brass plate it stands on. */
  ground: number;
  /** Where the finished skin stands, and how large. */
  home: { x: number; y: number; size: number };
  /** The camera goes up by `rise` px (what it sees goes down) and closer by `zoom`: the hall and the canvas together. Stays until set again. */
  camera(rise: number, zoom?: number): void;
  /** Darkness over the hall, under everything the scene draws, 0 to 1. Stays until set again. */
  dim(alpha: number): void;
  /** Draw the plinth, `k` of it risen out of the plate. */
  plinth(k: number): void;
  /** The geode that rolled in, whole or in pieces. */
  shell: Shell;
}

export interface Shell {
  /** The whole geode, its seam lit by `glow` (0 to 1) in the colour of the rarity. */
  whole(glow: number, dx?: number, dy?: number, sx?: number, sy?: number, turn?: number): void;
  /** The same stone in jagged pieces with a thickness: piece `i` moved from its place. */
  piece(i: number, dx: number, dy: number, turn: number, scale?: number, alpha?: number): void;
  /** The middle of each piece, from the middle of the geode, in design px. */
  readonly pieces: ReadonlyArray<{ x: number; y: number }>;
}

export interface ScenePlayer {
  /** Draw the scene at `t` seconds; `dt` since the last frame. Goes on being called after `seconds`: the last picture lives. */
  frame(t: number, dt: number): void;
  /** Skipped: go to the last picture at once. The next frame comes with `t` at `seconds` or later. */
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
