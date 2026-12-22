/**
 * Shared pieces for the hammer and buddy art.
 * Hammer design space: grip at (0,0), head centre at (0,-80), striking face towards -x.
 */
import { INK } from '../shared/theme';
import { cel, disc, inkStroke, poly, roundRect, shade, TAU, withAlpha, type CelTones, type Ctx, type Trace } from './fxMath';

export const HEAD_Y = -80;
/** Total design length that maps to stage.hammer.length. */
export const UNIT_LENGTH = 100;

export type Box = readonly [number, number, number, number];

// ---------- palettes ----------
export const GOLD: CelTones = { base: '#FFC22A', dark: '#A8660A', light: '#FFF1A0' };
export const BRASS: CelTones = { base: '#DDA23A', dark: '#8C5A17', light: '#FFE29A' };
export const COPPER: CelTones = { base: '#D9774A', dark: '#8A3D22', light: '#FFC0A0' };
export const STEEL: CelTones = { base: '#9AA8C2', dark: '#4E5874', light: '#F0F6FF' };
export const IRON: CelTones = { base: '#646A82', dark: '#33374A', light: '#B7BFD6' };
export const SILVER: CelTones = { base: '#C9D3E8', dark: '#77829F', light: '#FFFFFF' };

// ---------- sprite cache ----------
const sprites = new Map<string, HTMLCanvasElement>();
const SPRITE_LIMIT = 90;

/**
 * Draw static art through an offscreen canvas. `box` is the art's bounds in the current
 * user space; the sprite is rasterised at the current pixel scale (quantised).
 */
export function cached(ctx: Ctx, key: string, box: Box, paint: (c: Ctx) => void): void {
  if (typeof document === 'undefined' || typeof ctx.getTransform !== 'function') {
    paint(ctx);
    return;
  }
  const m = ctx.getTransform();
  const px = Math.hypot(m.a, m.b);
  if (!(px > 0.001)) return;
  const q = Math.min(9, 2 ** (Math.ceil(Math.log2(px) * 3 - 0.02) / 3));
  const id = `${key}@${q.toFixed(3)}`;
  const [x, y, w, h] = box;
  let c = sprites.get(id);
  if (c) {
    sprites.delete(id); // keep recently used entries at the back
  } else {
    c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w * q));
    c.height = Math.max(1, Math.ceil(h * q));
    const g = c.getContext('2d')!;
    g.setTransform(q, 0, 0, q, -x * q, -y * q);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    paint(g);
    if (sprites.size >= SPRITE_LIMIT) sprites.delete(sprites.keys().next().value!);
  }
  sprites.set(id, c);
  ctx.drawImage(c, x, y, c.width / q, c.height / q);
}

// ---------- materials ----------

/** Polished metal (or lacquer): soft top light, hard cel shadow, bevelled rim and ink outline. */
export function metal(ctx: Ctx, trace: Trace, box: Box, t: CelTones, lw: number, bevel = 1): void {
  const [x, y, w, h] = box;
  const g = ctx.createLinearGradient(x, y, x + w * 0.3, y + h);
  g.addColorStop(0, t.light);
  g.addColorStop(0.3, t.base);
  g.addColorStop(0.7, t.base);
  g.addColorStop(1, t.dark);
  ctx.beginPath();
  trace(ctx);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // hard shadow along the bottom
  ctx.fillStyle = withAlpha(t.dark, 0.6);
  ctx.beginPath();
  ctx.moveTo(x - 4, y + h * 0.8);
  ctx.quadraticCurveTo(x + w * 0.6, y + h * 0.74, x + w + 4, y + h * 0.56);
  ctx.lineTo(x + w + 4, y + h + 4);
  ctx.lineTo(x - 4, y + h + 4);
  ctx.closePath();
  ctx.fill();
  if (bevel > 0) {
    ctx.save();
    ctx.translate(1.3 * bevel, 2 * bevel);
    ctx.beginPath();
    trace(ctx);
    inkStroke(ctx, 2.4 * bevel, withAlpha(t.light, 0.95));
    ctx.restore();
    ctx.save();
    ctx.translate(-1.3 * bevel, -2 * bevel);
    ctx.beginPath();
    trace(ctx);
    inkStroke(ctx, 2.8 * bevel, withAlpha(t.dark, 0.9));
    ctx.restore();
  }
  ctx.restore();
  ctx.beginPath();
  trace(ctx);
  inkStroke(ctx, lw);
}

export function metalRect(
  ctx: Ctx, x: number, y: number, w: number, h: number, r: number, t: CelTones, lw: number, bevel = 1,
): void {
  metal(ctx, (c) => roundRect(c, x, y, w, h, r), [x, y, w, h], t, lw, bevel);
}

/** A flat cel plate. */
export function plate(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, tones: CelTones, lw: number): void {
  cel(ctx, (c) => roundRect(c, x, y, w, h, r), [x, y, w, h], tones, lw);
}

export function rivet(ctx: Ctx, x: number, y: number, r: number, fill: string, lw: number): void {
  disc(ctx, x, y, r, fill);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  inkStroke(ctx, lw * 0.55);
  disc(ctx, x - r * 0.3, y - r * 0.3, r * 0.34, 'rgba(255,255,255,0.9)');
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

/** A carved groove: dark line with a lit lower lip. */
export function engrave(ctx: Ctx, path: (c: Ctx) => void, dark: string, light: string, w = 1.3): void {
  ctx.save();
  ctx.translate(0.5, 0.9);
  ctx.beginPath();
  path(ctx);
  inkStroke(ctx, w, light);
  ctx.restore();
  ctx.beginPath();
  path(ctx);
  inkStroke(ctx, w, dark);
}

export type Motif = 'diamond' | 'rune' | 'dot' | 'wave';

/** A raised band with a repeating carved motif. Runs along the longer side. */
export function band(
  ctx: Ctx, x: number, y: number, w: number, h: number, t: CelTones, motif: Motif, lw: number,
): void {
  metalRect(ctx, x, y, w, h, Math.min(w, h) * 0.22, t, lw, 0.7);
  const vertical = h > w;
  const len = vertical ? h : w;
  const wid = vertical ? w : h;
  const s = wid * 0.27;
  const n = Math.max(1, Math.floor((len - 4) / (s * 2.6)));
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  if (vertical) ctx.rotate(Math.PI / 2);
  for (let i = 0; i < n; i++) {
    const u = (i - (n - 1) / 2) * ((len - 4) / n);
    if (motif === 'dot') {
      disc(ctx, u, 0, s * 0.72, t.dark);
      disc(ctx, u - s * 0.2, -s * 0.2, s * 0.34, t.light);
    } else if (motif === 'diamond') {
      ctx.fillStyle = t.dark;
      ctx.beginPath();
      poly(ctx, [u, -s, u + s, 0, u, s, u - s, 0]);
      ctx.fill();
      ctx.fillStyle = t.light;
      ctx.beginPath();
      poly(ctx, [u, -s, u, 0, u - s, 0]);
      ctx.fill();
    } else if (motif === 'rune') {
      const v = i % 3;
      engrave(ctx, (c) => {
        c.moveTo(u - s * 0.6, s);
        c.lineTo(u - s * 0.6 + (v === 1 ? s : 0), -s);
        if (v === 0) {
          c.lineTo(u + s * 0.7, -s * 0.2);
          c.lineTo(u - s * 0.6, s * 0.2);
        } else if (v === 1) {
          c.lineTo(u + s, s);
        } else {
          c.moveTo(u + s * 0.7, -s);
          c.lineTo(u - s * 0.6, 0);
          c.lineTo(u + s * 0.7, s);
        }
      }, t.dark, t.light, 1.1);
    } else {
      engrave(ctx, (c) => {
        c.moveTo(u - s * 1.2, s * 0.4);
        c.quadraticCurveTo(u - s * 0.4, -s * 1.2, u + s * 0.2, 0);
        c.quadraticCurveTo(u + s * 0.7, s, u + s * 1.2, -s * 0.3);
      }, t.dark, t.light, 1.1);
    }
  }
  ctx.restore();
}

/** A faceted cabochon in an optional metal bezel. */
export function gem(
  ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string, lw: number, bezel?: CelTones,
): void {
  if (bezel) {
    const bx = rx + Math.max(2, rx * 0.34);
    const by = ry + Math.max(2, ry * 0.34);
    metal(ctx, (c) => {
      c.moveTo(x + bx, y);
      c.ellipse(x, y, bx, by, 0, 0, TAU);
    }, [x - bx, y - by, bx * 2, by * 2], bezel, lw * 0.8, 0.6);
  }
  const outer: number[] = [];
  const inner: number[] = [];
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI / 2 + (i * TAU) / 8;
    outer.push(x + Math.cos(a) * rx, y + Math.sin(a) * ry);
    inner.push(x + Math.cos(a) * rx * 0.52, y + Math.sin(a) * ry * 0.52);
  }
  const tones = [0.5, 0.18, -0.12, -0.34, -0.42, -0.2, 0.22, 0.7];
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    ctx.beginPath();
    poly(ctx, [
      outer[i * 2]!, outer[i * 2 + 1]!, outer[j * 2]!, outer[j * 2 + 1]!,
      inner[j * 2]!, inner[j * 2 + 1]!, inner[i * 2]!, inner[i * 2 + 1]!,
    ]);
    ctx.fillStyle = shade(color, tones[i]!);
    ctx.fill();
  }
  ctx.beginPath();
  poly(ctx, inner);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.beginPath();
  poly(ctx, outer);
  inkStroke(ctx, lw * 0.75);
  disc(ctx, x - rx * 0.3, y - ry * 0.34, Math.min(rx, ry) * 0.2, '#FFFFFF');
}

// ---------- handle ----------
export interface HandleStyle {
  wood: CelTones;
  wrap: string;
  wrapDark: string;
  cap: CelTones;
  pommel: 'knob' | 'gem' | 'spike';
  gemColor?: string;
  /** Glowing inlay running up the shaft (drawn live). */
  inlay?: string;
  /** Ribbon hanging from the pommel (drawn live). */
  tassel?: string;
}

export const HANDLE_BOX: Box = [-16, -96, 32, 126];

/** The static handle. headY is where the head centre sits (negative). */
export function paintHandle(ctx: Ctx, h: HandleStyle, lw: number, headY: number): void {
  const top = headY + 6;
  const shaft: Trace = (c) => {
    c.moveTo(-5.4, 4);
    c.quadraticCurveTo(-4, -30, -4.8, top);
    c.lineTo(4.8, top);
    c.quadraticCurveTo(4, -30, 5.4, 4);
    c.closePath();
  };
  metal(ctx, shaft, [-5.4, top, 10.8, 4 - top], h.wood, lw, 0);
  gloss(ctx, -2.4, top + 6, -2.4, -34, 1.6, 0.55);
  ctx.strokeStyle = withAlpha(h.wood.dark, 0.8);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(1.8, top + 4);
  ctx.lineTo(1.8, -32);
  ctx.stroke();

  // criss-cross wrapped grip
  ctx.beginPath();
  roundRect(ctx, -6.6, -29, 13.2, 31, 3.5);
  ctx.fillStyle = h.wrap;
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let y = -34; y < 6; y += 7) {
    inkLine(ctx, [-8, y + 7, 8, y - 1], 2.6, h.wrapDark);
    inkLine(ctx, [-8, y - 1, 8, y + 7], 2.6, h.wrapDark);
    inkLine(ctx, [-8, y + 5.6, 8, y - 2.4], 0.9, 'rgba(255,255,255,0.28)');
    disc(ctx, 0, y + 3, 1.3, 'rgba(255,240,200,0.75)');
  }
  ctx.fillStyle = 'rgba(30,27,46,0.34)';
  ctx.fillRect(2.4, -30, 6, 34);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(-5.4, -30, 2.2, 34);
  ctx.restore();
  ctx.beginPath();
  roundRect(ctx, -6.6, -29, 13.2, 31, 3.5);
  inkStroke(ctx, lw);
  for (const y of [-33.5, 0]) metalRect(ctx, -7.8, y, 15.6, 6, 2.4, h.cap, lw * 0.85, 0.5);

  // pommel
  if (h.pommel === 'spike') {
    metal(ctx, (c) => poly(c, [-7, 6, 7, 6, 4.5, 11, 0, 20, -4.5, 11]), [-7, 6, 14, 14], h.cap, lw * 0.9, 0.6);
  } else {
    metal(ctx, (c) => {
      c.moveTo(-6, 6);
      c.bezierCurveTo(-11, 9, -8, 17, 0, 17);
      c.bezierCurveTo(8, 17, 11, 9, 6, 6);
      c.closePath();
    }, [-9, 6, 18, 11], h.cap, lw * 0.9, 0.6);
    if (h.pommel === 'gem') gem(ctx, 0, 11.4, 4, 4.4, h.gemColor ?? '#E8234F', lw * 0.8);
  }
}

export function liveHandle(ctx: Ctx, h: HandleStyle, lw: number, t: number, headY: number): void {
  if (h.inlay) {
    const a = 0.55 + 0.45 * Math.sin(t * 4);
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const y = -38 - i * 6.5;
      if (y < headY + 34) break;
      ctx.globalAlpha = Math.max(0.25, a - ((i + Math.floor(t * 6)) % 4) * 0.14);
      inkLine(ctx, [-2.6, y, 0, y - 3, 2.6, y], 1.5, h.inlay);
    }
    ctx.restore();
  }
  if (h.tassel) {
    const sway = Math.sin(t * 2.6) * 3.5;
    for (const [dx, len, w] of [[-3, 15, 4.6], [3, 11, 3.8]] as const) {
      ctx.beginPath();
      ctx.moveTo(dx * 0.6, 14);
      ctx.quadraticCurveTo(dx * 2 + sway * 0.4, 18, dx * 2.2 + sway, 14 + len);
      inkStroke(ctx, w + lw);
      inkStroke(ctx, w, h.tassel);
    }
    disc(ctx, 0, 15, 2.6, h.cap.light);
  }
}

/** A diagonal shine that sweeps across the clipped outline every `period` seconds. */
export function sweep(ctx: Ctx, outline: Trace, t: number, period: number, alpha = 0.7): void {
  const p = (((t % period) + period) % period) / period;
  if (p > 0.3) return;
  const x = -56 + (p / 0.3) * 112;
  ctx.save();
  ctx.beginPath();
  outline(ctx);
  ctx.clip();
  ctx.fillStyle = `rgba(255,255,255,${alpha})`;
  for (const [dx, w] of [[0, 9], [13, 3]] as const) {
    ctx.beginPath();
    poly(ctx, [x + dx, -44, x + dx + w, -44, x + dx + w - 26, 44, x + dx - 26, 44]);
    ctx.fill();
  }
  ctx.restore();
}

// ---------- effects ----------

export interface HammerDesign {
  /** Distance from the head centre to the striking face. */
  face: number;
  accent: string;
  /** Soft aura behind the head, or null for mundane hammers. */
  aura: string | null;
  /** 0 humble, 1 fine, 2 legendary: how grand the portrait backdrop is. */
  grade: 0 | 1 | 2;
  handle: HandleStyle;
  /** Head silhouette in head-local space, used for glows, shine and the electric rim. */
  outline: Trace;
  /** Swing trail colours, outer to core, as "r,g,b". */
  trail: readonly [string, string, string];
  /** Static head art (cached). */
  head(ctx: Ctx, lw: number): void;
  /** Animated art behind the head. */
  under?(ctx: Ctx, lw: number, t: number): void;
  /** Animated art over the head. */
  live?(ctx: Ctx, lw: number, t: number): void;
}

/** Additive soft dot. */
export function ember(ctx: Ctx, x: number, y: number, r: number, color: string, alpha: number): void {
  if (r <= 0.1 || alpha <= 0.01) return;
  ctx.globalAlpha *= alpha * 0.35;
  disc(ctx, x, y, r * 2.2, color);
  ctx.globalAlpha /= alpha * 0.35;
  ctx.globalAlpha *= alpha;
  disc(ctx, x, y, r, color);
  disc(ctx, x, y, r * 0.42, '#FFFFFF');
  ctx.globalAlpha /= alpha;
}

/** A jagged electric arc between two points. */
export function arc(
  ctx: Ctx, x1: number, y1: number, x2: number, y2: number, seed: number, color: string, w: number, jag = 6,
): void {
  const pts: number[] = [x1, y1];
  const nx = -(y2 - y1);
  const ny = x2 - x1;
  const n = Math.hypot(nx, ny) || 1;
  for (let i = 1; i < 6; i++) {
    const k = i / 6;
    const s = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
    const j = (s - Math.floor(s) - 0.5) * 2 * jag;
    pts.push(x1 + (x2 - x1) * k + (nx / n) * j, y1 + (y2 - y1) * k + (ny / n) * j);
  }
  pts.push(x2, y2);
  inkLine(ctx, pts, w * 2.6, withAlpha(color, 0.35));
  inkLine(ctx, pts, w * 1.3, color);
  inkLine(ctx, pts, w * 0.45, '#FFFFFF');
}
