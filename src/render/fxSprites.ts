/** Pre-rendered sprites (flying coins, gems, soft glows) so busy moments stay cheap. */
import { sprite } from './sprites';
import { COIN_DEEP, COIN_GOLD, GEM_DEEP, GEM_TEAL, INK } from '../shared/theme';
import { hash, poly, shade, sparkle, starPath, TAU, withAlpha, type Ctx } from './fxMath';

const SPRITE = 72;
const MAX_GLOWS = 48;

let coin: HTMLCanvasElement | null = null;
let gem: HTMLCanvasElement | null = null;
const glows = new Map<string, HTMLCanvasElement>();

function make(size: number, paint: (ctx: Ctx) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  paint(c.getContext('2d')!);
  return c;
}

export function coinSprite(): HTMLCanvasElement | HTMLImageElement {
  const art = sprite('icon/coin');
  if (art) return art;
  coin ??= make(SPRITE, (ctx) => {
    const m = SPRITE / 2;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(m, m, 34, 0, TAU);
    ctx.fill();
    ctx.fillStyle = COIN_DEEP;
    ctx.beginPath();
    ctx.arc(m, m, 29, 0, TAU);
    ctx.fill();
    ctx.fillStyle = COIN_GOLD;
    ctx.beginPath();
    ctx.arc(m - 2, m - 3, 25, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#FFF0A6';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(m - 1, m - 1, 20, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    starPath(ctx, m, m, 14, 6.4, 5, -Math.PI / 2);
    ctx.fillStyle = COIN_DEEP;
    ctx.fill();
    ctx.beginPath();
    starPath(ctx, m - 1.5, m - 2, 11, 5, 5, -Math.PI / 2);
    ctx.fillStyle = '#FFF0A6';
    ctx.fill();
    sparkle(ctx, 22, 20, 11, '#FFFFFF');
  });
  return coin;
}

export function gemSprite(): HTMLCanvasElement | HTMLImageElement {
  const art = sprite('icon/gem');
  if (art) return art;
  gem ??= make(SPRITE, (ctx) => {
    const outer = [18, 9, 54, 9, 69, 27, 36, 67, 3, 27];
    ctx.lineJoin = 'round';
    ctx.beginPath();
    poly(ctx, outer);
    ctx.fillStyle = GEM_TEAL;
    ctx.fill();
    const facets: Array<[number[], string]> = [
      [[18, 9, 26, 27, 3, 27], '#A6FFF0'],
      [[18, 9, 54, 9, 46, 27, 26, 27], '#D8FFF8'],
      [[26, 27, 46, 27, 36, 67], GEM_TEAL],
      [[46, 27, 69, 27, 36, 67], GEM_DEEP],
      [[3, 27, 26, 27, 36, 67], '#5CF0D8'],
      [[54, 9, 69, 27, 46, 27], '#4FE0CA'],
    ];
    for (const [pts, color] of facets) {
      ctx.beginPath();
      poly(ctx, pts);
      ctx.fillStyle = color;
      ctx.fill();
    }
    ctx.beginPath();
    poly(ctx, outer);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5.5;
    ctx.stroke();
    sparkle(ctx, 22, 18, 10, '#FFFFFF');
  });
  return gem;
}

const PRISM = ['#FF5D73', '#FFB020', '#FFE45C', '#4BE38A', '#4FB6FF', '#B36BFF'];
const rayFills = new Map<string, CanvasGradient>();

function rayFill(ctx: Ctx, color: string): CanvasGradient {
  let g = rayFills.get(color);
  if (!g) {
    g = ctx.createRadialGradient(0, 0, 0.15, 0, 0, 1);
    g.addColorStop(0, withAlpha(color, 1));
    g.addColorStop(1, withAlpha(color, 0));
    if (rayFills.size >= 24) rayFills.clear();
    rayFills.set(color, g);
  }
  return g;
}

/** A sunburst of light wedges of radius 1 at the origin (null = prismatic). Scale to size. */
export function drawBurstRays(ctx: Ctx, color: string | null): void {
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const half = i % 2 === 0 ? 0.12 : 0.075;
    ctx.fillStyle = rayFill(ctx, color ?? PRISM[i % PRISM.length]!);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 1, a - half, a + half);
    ctx.closePath();
    ctx.fill();
  }
}

/** Soft radial glow of a colour; draw it scaled with drawImage. */
export function glowSprite(color: string): HTMLCanvasElement {
  let g = glows.get(color);
  if (!g) {
    g = make(64, (ctx) => {
      const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, withAlpha(color, 1));
      grad.addColorStop(0.35, withAlpha(color, 0.6));
      grad.addColorStop(1, withAlpha(color, 0));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
    });
    if (glows.size >= MAX_GLOWS) glows.clear();
    glows.set(color, g);
  }
  return g;
}

// ---------- v4: debris, dust, light ----------
const ROCK = 56;
const rocks = new Map<string, HTMLCanvasElement>();

/** A faceted stone chunk of a colour, lit from the upper left. Four shapes per colour. */
export function rockSprite(color: string, variant: number): HTMLCanvasElement {
  const v = variant & 3;
  const key = `${color}|${v}`;
  let c = rocks.get(key);
  if (c) return c;
  c = make(ROCK, (ctx) => {
    const m = ROCK / 2;
    const n = 6 + (v % 2);
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + (hash(v * 9 + i) - 0.5) * 0.7;
      const d = m * (0.62 + hash(v * 31 + i * 7) * 0.3);
      pts.push([m + Math.cos(a) * d, m + Math.sin(a) * d * (v > 1 ? 0.72 : 0.95)]);
    }
    const hub: [number, number] = [m - 5, m - 6];
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.strokeStyle = 'rgba(30,16,46,0.95)';
    ctx.lineWidth = 6;
    ctx.stroke();
    for (let i = 0; i < n; i++) {
      const a = pts[i]!;
      const b = pts[(i + 1) % n]!;
      const nx = (a[0] + b[0]) / 2 - m;
      const ny = (a[1] + b[1]) / 2 - m;
      const lit = -(nx * 0.6 + ny * 0.8) / (Math.hypot(nx, ny) || 1);
      ctx.beginPath();
      poly(ctx, [hub[0], hub[1], a[0], a[1], b[0], b[1]]);
      ctx.fillStyle = shade(color, lit > 0 ? lit * 0.5 : lit * 0.55);
      ctx.fill();
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pts[Math.floor(n / 2)]![0], pts[Math.floor(n / 2)]![1]);
    ctx.lineTo(hub[0], hub[1]);
    ctx.lineTo(pts[n - 2]![0], pts[n - 2]![1]);
    ctx.stroke();
  });
  if (rocks.size >= 64) rocks.clear();
  rocks.set(key, c);
  return c;
}

const puffs = new Map<string, HTMLCanvasElement>();

/** A lumpy soft cloud, for dust and smoke. */
export function puffSprite(color: string): HTMLCanvasElement {
  let c = puffs.get(color);
  if (!c) {
    c = make(96, (ctx) => {
      for (const [x, y, r, a] of [
        [48, 54, 34, 0.7], [28, 56, 22, 0.75], [68, 56, 23, 0.75], [38, 36, 22, 0.7], [60, 38, 20, 0.65], [48, 62, 26, 0.6],
      ] as const) {
        const g = ctx.createRadialGradient(x, y - r * 0.2, r * 0.1, x, y, r);
        g.addColorStop(0, withAlpha(color, a));
        g.addColorStop(0.62, withAlpha(color, a * 0.75));
        g.addColorStop(1, withAlpha(color, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    });
    if (puffs.size >= 16) puffs.clear();
    puffs.set(color, c);
  }
  return c;
}

const flares = new Map<string, HTMLCanvasElement>();
export const FLARE_W = 256;
export const FLARE_H = 96;

/** A lens glint: a long streak, a short cross, a hot core and two faint ghosts. */
export function flareSprite(color: string): HTMLCanvasElement {
  let c = flares.get(color);
  if (!c) {
    c = document.createElement('canvas');
    c.width = FLARE_W;
    c.height = FLARE_H;
    const ctx = c.getContext('2d')!;
    const mx = FLARE_W / 2;
    const my = FLARE_H / 2;
    const blob = (x: number, y: number, rx: number, ry: number, col: string, a: number): void => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(rx, ry);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, withAlpha(col, a));
      g.addColorStop(0.4, withAlpha(col, a * 0.45));
      g.addColorStop(1, withAlpha(col, 0));
      ctx.fillStyle = g;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    };
    blob(mx, my, 46, 46, color, 0.75);
    blob(mx, my, 128, 7, color, 1);
    blob(mx, my, 112, 2.4, '#FFFFFF', 1);
    blob(mx, my, 3, 46, '#FFFFFF', 0.95);
    blob(mx, my, 17, 17, '#FFFFFF', 1);
    blob(mx - 74, my, 9, 9, color, 0.55);
    blob(mx + 92, my, 6, 6, color, 0.5);
    if (flares.size >= 12) flares.clear();
    flares.set(color, c);
  }
  return c;
}

const shafts = new Map<string, HTMLCanvasElement>();

/** A tapering blade of light, narrow at the bottom (the crack) and fading out at the top. */
export function shaftSprite(color: string): HTMLCanvasElement {
  let c = shafts.get(color);
  if (!c) {
    c = document.createElement('canvas');
    c.width = 64;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    for (const [bottom, top, col, a] of [[9, 32, color, 0.55], [5, 17, color, 0.8], [2.2, 6, '#FFFFFF', 0.9]] as const) {
      const g = ctx.createLinearGradient(0, 128, 0, 0);
      g.addColorStop(0, withAlpha(col, a));
      g.addColorStop(0.45, withAlpha(col, a * 0.5));
      g.addColorStop(1, withAlpha(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      poly(ctx, [32 - bottom, 128, 32 - top, 0, 32 + top, 0, 32 + bottom, 128]);
      ctx.fill();
    }
    if (shafts.size >= 16) shafts.clear();
    shafts.set(color, c);
  }
  return c;
}

const splinters = new Map<string, HTMLCanvasElement>();
export const SPLINTER_W = 28;
export const SPLINTER_H = 56;

/** A sliver of cut crystal: four facets, a bright ridge and a soft glow of its own colour. */
export function splinterSprite(color: string): HTMLCanvasElement {
  let c = splinters.get(color);
  if (!c) {
    c = document.createElement('canvas');
    c.width = SPLINTER_W;
    c.height = SPLINTER_H;
    const ctx = c.getContext('2d')!;
    const glow = ctx.createRadialGradient(14, 28, 0, 14, 28, 28);
    glow.addColorStop(0, withAlpha(color, 0.55));
    glow.addColorStop(1, withAlpha(color, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, SPLINTER_W, SPLINTER_H);
    const tip = [14, 4];
    const foot = [13, 52];
    const left = [6, 30];
    const right = [22, 24];
    const mid = [14.5, 27];
    const face = (a: number[], b: number[], d: number[], fill: string): void => {
      ctx.beginPath();
      poly(ctx, [a[0]!, a[1]!, b[0]!, b[1]!, d[0]!, d[1]!]);
      ctx.fillStyle = fill;
      ctx.fill();
    };
    face(tip, left, mid, '#FFFFFF');
    face(tip, right, mid, shade(color, 0.45));
    face(foot, left, mid, color);
    face(foot, right, mid, shade(color, -0.35));
    ctx.beginPath();
    poly(ctx, [tip[0]!, tip[1]!, right[0]!, right[1]!, foot[0]!, foot[1]!, left[0]!, left[1]!]);
    ctx.strokeStyle = shade(color, -0.55);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (splinters.size >= 24) splinters.clear();
    splinters.set(color, c);
  }
  return c;
}

const edges = new Map<string, [HTMLCanvasElement, HTMLCanvasElement]>();

/** One-pixel gradients (opaque at 0), for tinting the screen edges cheaply: [left-to-right, top-to-bottom]. */
export function edgeSprites(color: string): [HTMLCanvasElement, HTMLCanvasElement] {
  let pair = edges.get(color);
  if (!pair) {
    const build = (w: number, h: number): HTMLCanvasElement => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d')!;
      const g = ctx.createLinearGradient(0, 0, w > 1 ? w : 0, h > 1 ? h : 0);
      g.addColorStop(0, withAlpha(color, 1));
      g.addColorStop(0.4, withAlpha(color, 0.38));
      g.addColorStop(1, withAlpha(color, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      return c;
    };
    pair = [build(64, 1), build(1, 64)];
    if (edges.size >= 16) edges.clear();
    edges.set(color, pair);
  }
  return pair;
}

let spot: HTMLCanvasElement | null = null;
let backing: HTMLCanvasElement | null = null;

/** A soft disc of night that a find is held against. */
export function backingSprite(): HTMLCanvasElement {
  backing ??= make(128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(12,3,30,0.94)');
    g.addColorStop(0.54, 'rgba(14,4,34,0.9)');
    g.addColorStop(0.76, 'rgba(18,6,40,0.55)');
    g.addColorStop(1, 'rgba(18,6,40,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  return backing;
}

/** Night with a soft hole in the middle: the spotlight of a reveal. */
export function spotSprite(): HTMLCanvasElement {
  spot ??= make(128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(16,4,44,0)');
    g.addColorStop(0.17, 'rgba(16,4,44,0.05)');
    g.addColorStop(0.42, 'rgba(16,4,44,0.8)');
    g.addColorStop(1, 'rgba(12,2,36,1)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  return spot;
}
