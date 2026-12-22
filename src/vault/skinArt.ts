/**
 * How a worn skin looks. STUB with the agreed interface: the skin art pass fills it in.
 * Callers on the stage (renderer, Deep Dig) use drawStageHammer and drawSkinImpact;
 * menus use drawSkinPortrait and skinImageUrl.
 */
import { drawHammer, type HammerPose } from '../render/hammerRenderer';
import type { HammerVisual } from '../shared/types';

let worn: string | null = null;

/** The vault calls this on load and whenever the worn skin changes. */
export function setWornSkin(id: string | null): void {
  worn = id;
}

export const wornSkin = (): string | null => worn;

/** The hammer as it appears in play: the worn skin if any, else `visual`. Grip at pose.x/y. */
export function drawStageHammer(
  ctx: CanvasRenderingContext2D, visual: HammerVisual, pose: HammerPose, time: number,
): void {
  drawHammer(ctx, visual, pose, time);
}

/** The worn skin's own burst at the point of impact. `age` in seconds, `r` the target radius. */
export function drawSkinImpact(_ctx: CanvasRenderingContext2D, _x: number, _y: number, _age: number, _r: number): void {}

/** Animated portrait centred at (x, y) inside a size x size box. */
export function drawSkinPortrait(
  _ctx: CanvasRenderingContext2D, _id: string, _x: number, _y: number, _size: number, _time: number,
): void {}

/** A still image of the skin for DOM use; '' until the art exists. */
export function skinImageUrl(_id: string): string {
  return '';
}
