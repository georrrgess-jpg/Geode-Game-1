/** Shared painting helpers and scene geometry for the workshop backgrounds. */
import { INK } from '../shared/theme';

export type Ctx = CanvasRenderingContext2D;

export interface Rect { x: number; y: number; w: number; h: number }

/** Everything a painter needs to compose a scene, in CSS px. */
export interface Geo {
  W: number;
  H: number;
  /** Visible stage (between the HUD bars). */
  top: number;
  bottom: number;
  /** Unit scale for props: 1 at a 390px phone. */
  s: number;
  cx: number;
  gy: number;
  r: number;
  /** Bench top: back edge, geode resting line, front edge, front-lip thickness. */
  backY: number;
  benchY: number;
  frontY: number;
  lipH: number;
  win: Rect;
  lamp: { x: number; y: number; r: number };
  shelf: { x0: number; x1: number; y: number };
  /** Top of the wainscot that runs along the back of the bench. */
  wainY: number;
  /** Work mat under the geode: centre, half-width at the front, back and front edges. */
  mat: { cx: number; half: number; y0: number; y1: number };
  /** Timing-bar rectangle to keep calm, or null (thumbnails). */
  bar: Rect | null;
}

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

function parse(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgba(hex: string, a: number): string {
  const [r, g, b] = parse(hex);
  return `rgba(${r},${g},${b},${a})`;
}

/** amt > 0 mixes toward white, amt < 0 toward ink. */
export function tone(hex: string, amt: number): string {
  const [r, g, b] = parse(hex);
  const [tr, tg, tb] = amt >= 0 ? [255, 255, 255] : parse(INK);
  const k = Math.min(1, Math.abs(amt));
  return `rgb(${Math.round(lerp(r, tr!, k))},${Math.round(lerp(g, tg!, k))},${Math.round(lerp(b, tb!, k))})`;
}

export function makeCanvas(w: number, h: number, dpr: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * dpr));
  c.height = Math.max(1, Math.round(h * dpr));
  const ctx = c.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return [c, ctx];
}

export function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}

export function poly(ctx: Ctx, pts: ReadonlyArray<readonly [number, number]>, close = true): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (close) ctx.closePath();
}

export function circle(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
}

export function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, rot = 0): void {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, Math.PI * 2);
}

export function ink(ctx: Ctx, width = 2.5, color: string = INK): void {
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

/** Fill the current path then outline it. */
export function paint(ctx: Ctx, fill: string | CanvasGradient | CanvasPattern, width = 2.5): void {
  ctx.fillStyle = fill;
  ctx.fill();
  if (width > 0) ink(ctx, width);
}

export function vGrad(ctx: Ctx, y0: number, y1: number, stops: Array<[number, string]>): CanvasGradient {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

export function hGrad(ctx: Ctx, x0: number, x1: number, stops: Array<[number, string]>): CanvasGradient {
  const g = ctx.createLinearGradient(x0, 0, x1, 0);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

/** Soft radial blob of colour "r,g,b". */
export function glow(ctx: Ctx, x: number, y: number, r: number, rgb: string, a: number): void {
  if (r <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(0.45, `rgba(${rgb},${a * 0.45})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** Soft elliptical contact shadow. */
export function shadow(ctx: Ctx, x: number, y: number, rx: number, ry: number, a = 0.35): void {
  if (rx <= 0 || ry <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  glow(ctx, 0, 0, rx * 1.15, '20,10,22', a * 1.3);
  ctx.restore();
}

export interface WoodOptions {
  base: string;
  dark: string;
  light: string;
  seed: number;
  /** Grain runs vertically instead of horizontally. */
  vertical?: boolean;
  knots?: number;
  /** Multiplier on grain contrast. */
  grain?: number;
}

/** Fill a rectangle with hand-painted wood grain (no outline). */
export function wood(ctx: Ctx, x: number, y: number, w: number, h: number, o: WoodOptions): void {
  if (w <= 0 || h <= 0) return;
  const rand = rng(o.seed);
  const g = o.grain ?? 1;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = o.base;
  ctx.fillRect(x, y, w, h);
  if (o.vertical) {
    ctx.translate(x + w, y);
    ctx.rotate(Math.PI / 2);
    [w, h] = [h, w];
    x = 0;
    y = 0;
  }
  // Broad painterly bands.
  for (let i = 0; i < 6; i++) {
    const by = y + rand() * h;
    ctx.fillStyle = rgba(rand() < 0.5 ? o.dark : o.light, (0.08 + rand() * 0.12) * g);
    oval(ctx, x + rand() * w, by, w * (0.3 + rand() * 0.5), Math.max(2, h * (0.04 + rand() * 0.14)));
    ctx.fill();
  }
  const knots: Array<[number, number, number]> = [];
  for (let i = 0; i < (o.knots ?? 0); i++) {
    knots.push([x + w * (0.12 + rand() * 0.76), y + h * (0.2 + rand() * 0.6), 2.5 + rand() * 4]);
  }
  const lines = Math.max(3, Math.round(h / 5.5));
  for (let i = 0; i < lines; i++) {
    const ly = y + ((i + rand() * 0.8) / lines) * h;
    const amp = 0.6 + rand() * 1.8;
    const freq = 0.012 + rand() * 0.02;
    const ph = rand() * 7;
    ctx.beginPath();
    for (let px = -4; px <= w + 8; px += 8) {
      let py = ly + Math.sin(px * freq + ph) * amp;
      for (const [kx, ky, kr] of knots) {
        const dx = (x + px - kx) / (kr * 3.4);
        const dy = py - ky;
        const push = Math.exp(-dx * dx) * kr * 1.6;
        if (Math.abs(dy) < kr * 3) py += dy >= 0 ? push : -push;
      }
      if (px === -4) ctx.moveTo(x + px, py);
      else ctx.lineTo(x + px, py);
    }
    const isLight = rand() < 0.3;
    ctx.strokeStyle = rgba(isLight ? o.light : o.dark, (0.16 + rand() * 0.34) * g);
    ctx.lineWidth = 0.6 + rand() * 1.5;
    ctx.stroke();
  }
  for (const [kx, ky, kr] of knots) {
    ctx.fillStyle = rgba(o.dark, 0.75 * g);
    oval(ctx, kx, ky, kr * 1.5, kr * 0.8);
    ctx.fill();
    for (let k = 1; k <= 2; k++) {
      oval(ctx, kx, ky, kr * (1.5 + k * 0.9), kr * (0.8 + k * 0.5));
      ctx.strokeStyle = rgba(o.dark, (0.4 / k) * g);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.fillStyle = rgba(o.light, 0.35);
    oval(ctx, kx - kr * 0.4, ky - kr * 0.25, kr * 0.4, kr * 0.18);
    ctx.fill();
  }
  ctx.restore();
}

/** Domed metal nail / rivet / knob head. */
export function stud(ctx: Ctx, x: number, y: number, r: number, base: string, lightC: string, outline = 1.5): void {
  circle(ctx, x + r * 0.25, y + r * 0.45, r);
  ctx.fillStyle = 'rgba(20,10,20,0.35)';
  ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.35, lightC);
  g.addColorStop(1, base);
  circle(ctx, x, y, r);
  paint(ctx, g, outline);
}

/** A standing crystal point rooted at (x, y), leaning by `lean` radians. */
export function crystal(ctx: Ctx, x: number, y: number, w: number, h: number, lean: number, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean);
  poly(ctx, [[-w / 2, 0], [-w / 2, -h * 0.72], [0, -h], [w / 2, -h * 0.72], [w / 2, 0]]);
  paint(ctx, color, 2);
  poly(ctx, [[-w / 2 + 1.5, -1], [-w / 2 + 1.5, -h * 0.71], [0, -h + 2.5], [-w * 0.05, -h * 0.66], [-w * 0.05, -1]]);
  ctx.fillStyle = tone(color, 0.5);
  ctx.fill();
  poly(ctx, [[w * 0.22, -1], [w * 0.22, -h * 0.68], [w / 2 - 1.5, -h * 0.71], [w / 2 - 1.5, -1]]);
  ctx.fillStyle = rgba('#1E1B2E', 0.22);
  ctx.fill();
  ctx.restore();
}

/** Four-point sparkle. */
export function sparkle(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  if (r <= 0) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}

/** Leaf with a midrib, pointing along `angle` from its stem at (x, y). */
export function leaf(ctx: Ctx, x: number, y: number, len: number, angle: number, color: string, outline = 1.6): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.2, -len * 0.42, len * 0.72, -len * 0.36, len, 0);
  ctx.bezierCurveTo(len * 0.72, len * 0.36, len * 0.2, len * 0.42, 0, 0);
  ctx.closePath();
  paint(ctx, color, outline);
  ctx.beginPath();
  ctx.moveTo(len * 0.05, 0);
  ctx.quadraticCurveTo(len * 0.5, -len * 0.06, len * 0.86, 0);
  ctx.strokeStyle = 'rgba(255,255,220,0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
}

/** Soft ambient occlusion: a band that is darkest on the given side and fades across. */
export function ao(ctx: Ctx, x: number, y: number, w: number, h: number, from: 'top' | 'bottom' | 'left' | 'right', a: number): void {
  if (w <= 0 || h <= 0) return;
  const [x0, y0, x1, y1] = from === 'top' ? [x, y, x, y + h] : from === 'bottom' ? [x, y + h, x, y]
    : from === 'left' ? [x, y, x + w, y] : [x + w, y, x, y];
  const g = ctx.createLinearGradient(x0!, y0!, x1!, y1!);
  g.addColorStop(0, `rgba(16,8,20,${a})`);
  g.addColorStop(0.4, `rgba(16,8,20,${a * 0.45})`);
  g.addColorStop(1, 'rgba(16,8,20,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}

/** A bevelled slab lit from the upper left, with an ink outline. */
export function slab(
  ctx: Ctx, x: number, y: number, w: number, h: number, r: number, base: string, outline = 2.5, lift = 0.22,
): void {
  if (w <= 0 || h <= 0) return;
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = vGrad(ctx, y, y + h, [[0, tone(base, lift)], [0.5, base], [1, tone(base, -0.28)]]);
  ctx.fill();
  if (h > 6 && w > 6) {
    ctx.beginPath();
    ctx.moveTo(x + Math.max(2, r * 0.6), y + outline * 0.5 + 1);
    ctx.lineTo(x + w - Math.max(2, r * 0.6), y + outline * 0.5 + 1);
    ink(ctx, 1.3, 'rgba(255,240,215,0.45)');
  }
  rr(ctx, x, y, w, h, r);
  if (outline > 0) ink(ctx, outline);
}

/** Polished metal gradient running left to right. */
export function metal(ctx: Ctx, x0: number, x1: number, base: string, hi: string): CanvasGradient {
  return hGrad(ctx, x0, x1, [[0, tone(base, -0.3)], [0.28, hi], [0.55, base], [0.8, hi], [1, tone(base, -0.38)]]);
}
