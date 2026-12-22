/** Pre-rendered sprites (flying coins, gems, soft glows) so busy moments stay cheap. */
import { sprite } from './sprites';
import { COIN_DEEP, COIN_GOLD, GEM_DEEP, GEM_TEAL, INK } from '../shared/theme';
import { poly, sparkle, starPath, TAU, withAlpha, type Ctx } from './fxMath';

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
