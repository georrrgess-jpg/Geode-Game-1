/** Shared pieces for the hammer designs. Design space: grip at (0,0), head centre at (0,-80), striking face to -x. */
import { INK } from '../shared/theme';
import { cel, inkStroke, roundRect, type CelTones, type Ctx, type Trace } from './fxMath';

export const HEAD_Y = -80;
/** Total design length that maps to stage.hammer.length. */
export const UNIT_LENGTH = 100;

export interface HandleStyle {
  wood: CelTones;
  wrap: string;
  wrapDark: string;
  cap: CelTones;
  /** Glowing rings instead of a leather wrap. */
  rings?: string;
}

export interface HammerDesign {
  /** Distance from the head centre to the striking face. */
  face: number;
  accent: string;
  /** Soft aura behind the head, or null for mundane hammers. */
  aura: string | null;
  handle: HandleStyle;
  /** Head silhouette in head-local space, used for glows and the electric rim. */
  outline: Trace;
  head(ctx: Ctx, lw: number, t: number): void;
  behind?(ctx: Ctx, lw: number, t: number): void;
  front?(ctx: Ctx, lw: number, t: number): void;
}

export function drawHandle(ctx: Ctx, h: HandleStyle, lw: number, t: number): void {
  const shaft: Trace = (c) => {
    c.moveTo(-4.6, 4);
    c.lineTo(-4, -72);
    c.lineTo(4, -72);
    c.lineTo(4.6, 4);
    c.closePath();
  };
  ctx.beginPath();
  shaft(ctx);
  ctx.fillStyle = h.wood.base;
  ctx.fill();
  ctx.fillStyle = h.wood.light;
  ctx.fillRect(-3.4, -71, 2.4, 74);
  ctx.fillStyle = h.wood.dark;
  ctx.fillRect(1.4, -71, 3, 74);
  ctx.beginPath();
  shaft(ctx);
  inkStroke(ctx, lw);

  if (h.rings) {
    const pulse = 0.55 + 0.45 * Math.sin(t * 4);
    for (let i = 0; i < 4; i++) {
      const y = -10 - i * 14;
      ctx.beginPath();
      roundRect(ctx, -6.4, y - 2.6, 12.8, 5.2, 2.4);
      ctx.fillStyle = h.wrapDark;
      ctx.fill();
      inkStroke(ctx, lw * 0.8);
      ctx.globalAlpha = Math.max(0.25, pulse - i * 0.1);
      ctx.fillStyle = h.rings;
      ctx.fillRect(-5, y - 1, 10, 2);
      ctx.globalAlpha = 1;
    }
  } else {
    // leather grip with diagonal stitching
    ctx.beginPath();
    roundRect(ctx, -6, -24, 12, 27, 3.5);
    ctx.fillStyle = h.wrap;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = h.wrapDark;
    ctx.lineWidth = 2.2;
    for (let y = -26; y < 8; y += 6) {
      ctx.beginPath();
      ctx.moveTo(-8, y + 4);
      ctx.lineTo(8, y - 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(30,27,46,0.28)';
    ctx.fillRect(2, -26, 6, 32);
    ctx.restore();
    ctx.beginPath();
    roundRect(ctx, -6, -24, 12, 27, 3.5);
    inkStroke(ctx, lw);
  }
  cel(ctx, (c) => roundRect(c, -6.8, 2, 13.6, 8, 3.6), [-6.8, 2, 13.6, 8], h.cap, lw);
}

/** A band or plate with a cel look. */
export function plate(
  ctx: Ctx, x: number, y: number, w: number, h: number, r: number, tones: CelTones, lw: number,
): void {
  cel(ctx, (c) => roundRect(c, x, y, w, h, r), [x, y, w, h], tones, lw);
}

export function rivet(ctx: Ctx, x: number, y: number, r: number, fill: string, lw: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  inkStroke(ctx, lw * 0.6);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.beginPath();
  ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.32, 0, Math.PI * 2);
  ctx.fill();
}

/** Glossy highlight stroke. */
export function gloss(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, w: number, alpha = 0.85): void {
  ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

export function inkLine(ctx: Ctx, pts: readonly number[], w: number, color: string = INK): void {
  ctx.beginPath();
  ctx.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i]!, pts[i + 1]!);
  inkStroke(ctx, w, color);
}

/** A diagonal shine that sweeps across the clipped outline every `period` seconds. */
export function sweep(ctx: Ctx, outline: Trace, t: number, period: number, alpha = 0.7): void {
  const p = (t % period) / period;
  if (p > 0.3) return;
  const x = -52 + (p / 0.3) * 104;
  ctx.save();
  ctx.beginPath();
  outline(ctx);
  ctx.clip();
  ctx.fillStyle = `rgba(255,255,255,${alpha})`;
  ctx.beginPath();
  ctx.moveTo(x, -34);
  ctx.lineTo(x + 9, -34);
  ctx.lineTo(x - 9, 34);
  ctx.lineTo(x - 18, 34);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
