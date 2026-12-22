/** Small cached paintings with an anchor, so the live layer only ever blits. */
import { type Ctx, makeCanvas } from './bgPaint';

export interface Sprite {
  c: HTMLCanvasElement;
  w: number;
  h: number;
  /** Anchor inside the sprite, in CSS px. */
  ax: number;
  ay: number;
}

export function sprite(w: number, h: number, ax: number, ay: number, dpr: number, paintFn: (ctx: Ctx) => void): Sprite {
  const [c, ctx] = makeCanvas(w, h, dpr);
  ctx.translate(ax, ay);
  paintFn(ctx);
  return { c, w, h, ax, ay };
}

export function put(ctx: Ctx, sp: Sprite, x: number, y: number, k = 1): void {
  ctx.drawImage(sp.c, x - sp.ax * k, y - sp.ay * k, sp.w * k, sp.h * k);
}
