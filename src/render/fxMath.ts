/** Small maths and drawing helpers shared by the hammer, chisel and VFX art. */
import { INK } from '../shared/theme';

export const TAU = Math.PI * 2;
export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;
export const easeInCubic = (t: number): number => t * t * t;
export const easeInOut = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOutBack = (t: number, s = 1.9): number => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2;

/** Deterministic pseudo-random 0..1 from a number. */
export const hash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export const rand = (a: number, b: number): number => a + Math.random() * (b - a);

export type Ctx = CanvasRenderingContext2D;
export type Trace = (ctx: Ctx) => void;

export function poly(ctx: Ctx, pts: readonly number[]): void {
  ctx.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i]!, pts[i + 1]!);
  ctx.closePath();
}

export function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const k = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}

export function disc(ctx: Ctx, x: number, y: number, r: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

export function inkStroke(ctx: Ctx, width: number, color: string = INK): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

export interface CelTones {
  base: string;
  dark: string;
  light: string;
}

/**
 * Cel-shaded ink shape lit from the upper left: flat base, a hard-edged shadow along the
 * bottom/right, a light band along the top, then an ink outline.
 * box is the shape's bounding box, used to place the bands.
 */
export function cel(
  ctx: Ctx, trace: Trace, box: readonly [number, number, number, number], tones: CelTones, lw: number,
): void {
  const [x, y, w, h] = box;
  ctx.beginPath();
  trace(ctx);
  ctx.fillStyle = tones.base;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = tones.dark;
  ctx.beginPath();
  ctx.moveTo(x - 4, y + h * 0.7);
  ctx.quadraticCurveTo(x + w * 0.55, y + h * 0.66, x + w * 0.84, y + h * 0.3);
  ctx.lineTo(x + w * 0.9, y - 4);
  ctx.lineTo(x + w + 4, y - 4);
  ctx.lineTo(x + w + 4, y + h + 4);
  ctx.lineTo(x - 4, y + h + 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = tones.light;
  ctx.beginPath();
  ctx.moveTo(x - 4, y - 4);
  ctx.lineTo(x + w * 0.8, y - 4);
  ctx.quadraticCurveTo(x + w * 0.4, y + h * 0.2, x - 4, y + h * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  trace(ctx);
  inkStroke(ctx, lw);
}

/** Four-point sparkle. */
export function sparkle(ctx: Ctx, x: number, y: number, r: number, color: string, rot = 0): void {
  if (r <= 0.2) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = rot + (i * Math.PI) / 4;
    const k = i % 2 === 0 ? r : r * 0.22;
    const px = x + Math.cos(a) * k;
    const py = y + Math.sin(a) * k;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

export function starPath(ctx: Ctx, x: number, y: number, r: number, inner: number, points: number, rot: number): void {
  for (let i = 0; i < points * 2; i++) {
    const a = rot + (i * Math.PI) / points;
    const k = i % 2 === 0 ? r : inner;
    const px = x + Math.cos(a) * k;
    const py = y + Math.sin(a) * k;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function heartPath(ctx: Ctx, x: number, y: number, s: number): void {
  ctx.moveTo(x, y + s * 0.8);
  ctx.bezierCurveTo(x - s * 1.3, y - s * 0.05, x - s * 0.7, y - s * 1.05, x, y - s * 0.4);
  ctx.bezierCurveTo(x + s * 0.7, y - s * 1.05, x + s * 1.3, y - s * 0.05, x, y + s * 0.8);
  ctx.closePath();
}

/** Toothed gear outline with its hub at (x, y). */
export function gearPath(ctx: Ctx, x: number, y: number, r: number, teeth: number, rot: number): void {
  const step = TAU / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = rot + i * step;
    const pts: Array<[number, number]> = [
      [a, r * 0.78], [a + step * 0.18, r], [a + step * 0.46, r], [a + step * 0.64, r * 0.78],
    ];
    for (let j = 0; j < pts.length; j++) {
      const px = x + Math.cos(pts[j]![0]) * pts[j]![1];
      const py = y + Math.sin(pts[j]![0]) * pts[j]![1];
      if (i === 0 && j === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
  }
  ctx.closePath();
}

/** Radial glow without building a new gradient per call site. */
export function glow(ctx: Ctx, x: number, y: number, r: number, color: string, alpha = 1): void {
  if (r <= 0 || alpha <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, withAlpha(color, alpha));
  g.addColorStop(0.45, withAlpha(color, alpha * 0.45));
  g.addColorStop(1, withAlpha(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** '#rrggbb' + alpha -> rgba(). Non-hex strings are returned unchanged. */
export function withAlpha(color: string, a: number): string {
  if (color.length !== 7 || color[0] !== '#') return color;
  const n = parseInt(color.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${clamp(a, 0, 1).toFixed(3)})`;
}

/** Lighten (t > 0) or darken (t < 0) a '#rrggbb' colour, returning '#rrggbb'. */
export function shade(color: string, t: number): string {
  if (color.length !== 7 || color[0] !== '#') return color;
  const n = parseInt(color.slice(1), 16);
  const target = t > 0 ? 255 : 0;
  const k = Math.abs(t);
  const f = (c: number): number => Math.round(c + (target - c) * k);
  const out = (f((n >> 16) & 255) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255);
  return '#' + out.toString(16).padStart(6, '0');
}
