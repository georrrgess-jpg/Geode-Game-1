/** Shared helpers for the geode and crystal art: colour, seeded noise, paths and the sprite cache. */

export type Pt = [number, number];
export type RGB = [number, number, number];
export type Ctx = CanvasRenderingContext2D;

export const TAU = Math.PI * 2;

export const clamp = (v: number, lo = 0, hi = 1): number => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);
export function easeOutBack(t: number, s = 1.70158): number {
  const u = t - 1;
  return 1 + (s + 1) * u * u * u + s * u * u;
}

/** Small deterministic PRNG so every geode keeps its shape between frames. */
export function rng(seed: number): () => number {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- Colour ----------
const rgbCache = new Map<string, RGB>();

export function rgb(hex: string): RGB {
  let c = rgbCache.get(hex);
  if (!c) {
    const n = parseInt(hex.slice(1), 16);
    c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    rgbCache.set(hex, c);
  }
  return c;
}

export function css(c: RGB, a = 1): string {
  return a >= 1
    ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`
    : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${Math.max(0, a).toFixed(3)})`;
}

export function mixRgb(a: RGB, b: RGB, t: number): RGB {
  const k = clamp(t);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

export const mix = (a: string, b: string, t: number): string => css(mixRgb(rgb(a), rgb(b), t));
export const alpha = (hex: string, a: number): string => css(rgb(hex), a);

export function hsl(h: number, s: number, l: number, a = 1): string {
  return `hsla(${((h % 360) + 360) % 360 | 0},${s}%,${l}%,${Math.max(0, a).toFixed(3)})`;
}

// ---------- Paths ----------
export function tracePoly(ctx: Ctx, pts: readonly Pt[]): void {
  ctx.moveTo(pts[0]![0], pts[0]![1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]![0], pts[i]![1]);
  ctx.closePath();
}

/** Closed smooth curve through the midpoints of a polygon. */
export function traceSmooth(ctx: Ctx, pts: readonly Pt[]): void {
  const n = pts.length;
  const last = pts[n - 1]!;
  const first = pts[0]!;
  ctx.moveTo((last[0] + first[0]) / 2, (last[1] + first[1]) / 2);
  for (let i = 0; i < n; i++) {
    const p = pts[i]!;
    const q = pts[(i + 1) % n]!;
    ctx.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  }
  ctx.closePath();
}

export function fillPoly(ctx: Ctx, pts: readonly Pt[], fill: string | CanvasGradient): void {
  ctx.beginPath();
  tracePoly(ctx, pts);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function strokeLine(ctx: Ctx, pts: readonly Pt[], style: string, width: number): void {
  ctx.beginPath();
  ctx.moveTo(pts[0]![0], pts[0]![1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]![0], pts[i]![1]);
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** Soft round glow without shadowBlur. */
export function glow(ctx: Ctx, x: number, y: number, radius: number, color: RGB, a: number, ry = radius): void {
  if (a <= 0.004 || radius <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / radius);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  g.addColorStop(0, css(color, a));
  g.addColorStop(0.45, css(color, a * 0.55));
  g.addColorStop(1, css(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
  ctx.restore();
}

/** Four-point twinkle. */
export function glint(ctx: Ctx, x: number, y: number, size: number, color: string, a = 1): void {
  if (a <= 0.02 || size <= 0.001) return;
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * clamp(a);
  const w = size * 0.16;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.quadraticCurveTo(x + w, y - w, x + size * 0.72, y);
  ctx.quadraticCurveTo(x + w, y + w, x, y + size);
  ctx.quadraticCurveTo(x - w, y + w, x - size * 0.72, y);
  ctx.quadraticCurveTo(x - w, y - w, x, y - size);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, size * 0.2, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = prev;
}

/** Rotating light rays fading outward. */
export function rays(
  ctx: Ctx, x: number, y: number, radius: number, count: number, spin: number,
  color: (i: number) => string, a: number,
): void {
  if (a <= 0.01) return;
  const prev = ctx.globalAlpha;
  const half = (Math.PI / count) * 0.42;
  for (let i = 0; i < count; i++) {
    const ang = spin + (i * TAU) / count;
    const len = radius * (i % 2 ? 0.78 : 1);
    for (let layer = 0; layer < 3; layer++) {
      const l = len * (0.55 + layer * 0.225);
      ctx.globalAlpha = prev * a * 0.42;
      ctx.fillStyle = color(i);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang - half) * l, y + Math.sin(ang - half) * l);
      ctx.lineTo(x + Math.cos(ang + half) * l, y + Math.sin(ang + half) * l);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.globalAlpha = prev;
}

// ---------- Pre-rendered glow ----------
const orbs = new Map<string, HTMLCanvasElement>();

/**
 * The same soft light as `glow`, blitted from a small cached sprite: far cheaper per frame
 * than building a radial gradient.
 */
export function orb(ctx: Ctx, x: number, y: number, rx: number, color: RGB, a: number, ry = rx): void {
  if (a <= 0.008 || rx <= 0) return;
  const key = `${color[0] >> 3},${color[1] >> 3},${color[2] >> 3}`;
  let img = orbs.get(key);
  if (!img) {
    img = document.createElement('canvas');
    img.width = img.height = 96;
    const c = img.getContext('2d');
    if (c) glow(c, 48, 48, 48, color, 1);
    orbs.set(key, img);
    if (orbs.size > 96) orbs.delete(orbs.keys().next().value as string);
  }
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * clamp(a);
  ctx.drawImage(img, x - rx, y - ry, rx * 2, ry * 2);
  ctx.globalAlpha = prev;
}

// ---------- Sprites ----------
/**
 * Effective pixel density of a context, including any scale the caller applied. Rounded to
 * halves so a screen-shake zoom or a spring animation does not repaint sprites every frame.
 */
export function dprOf(ctx: Ctx): number {
  const m = ctx.getTransform();
  return clamp(Math.round(Math.hypot(m.a, m.b) * 2) / 2, 0.5, 3);
}

/** Quantise a pixel size so animated scales reuse sprites instead of repainting every frame. */
export function bucket(px: number): number {
  const v = clamp(px, 16, 720);
  if (v <= 128) return Math.ceil(v / 8) * 8;
  return Math.round(128 * Math.pow(1.12, Math.ceil(Math.log(v / 128) / Math.log(1.12) - 1e-6)));
}

/** LRU cache of offscreen canvases bounded by entry count and total pixels. */
export class SpriteCache {
  private readonly map = new Map<string, HTMLCanvasElement>();
  private pixels = 0;

  constructor(private readonly maxEntries: number, private readonly maxPixels: number) {}

  has(key: string): boolean {
    return this.map.has(key);
  }

  get(key: string, w: number, h: number, paint: (ctx: Ctx) => void): HTMLCanvasElement {
    const hit = this.map.get(key);
    if (hit) {
      this.map.delete(key);
      this.map.set(key, hit);
      return hit;
    }
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(w));
    canvas.height = Math.max(1, Math.ceil(h));
    const c = canvas.getContext('2d');
    if (c) {
      c.lineJoin = 'round';
      c.lineCap = 'round';
      paint(c);
    }
    this.map.set(key, canvas);
    this.pixels += canvas.width * canvas.height;
    while (this.map.size > 1 && (this.map.size > this.maxEntries || this.pixels > this.maxPixels)) {
      const oldest = this.map.keys().next().value as string;
      const old = this.map.get(oldest)!;
      this.pixels -= old.width * old.height;
      this.map.delete(oldest);
    }
    return canvas;
  }
}

let reducedQuery: MediaQueryList | null = null;
export function reducedMotion(): boolean {
  if (!reducedQuery && typeof matchMedia === 'function') reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
  return reducedQuery?.matches ?? false;
}
