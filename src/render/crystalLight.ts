/**
 * The living light of a crystal: a glow that wanders from facet to facet inside the stone, a spark that jumps between
 * its points, and caustics that swim on its stand. Everything is painted once into one small sheet per crystal, from its
 * own picture, so the light can only fall where there is stone. In motion two or three cells of that sheet are laid over
 * the crystal and fade into each other: no filter, no gradient, no canvas made.
 */
import type { CrystalDef } from '../shared/types';
import { CRYSTAL_TIPS } from './crystalMeta';
import { SpriteCache, TAU, clamp, makeCanvas, reducedMotion, rgb, type Ctx } from './geodeUtil';
import { sprite } from './sprites';

/** Where the light rests inside the stone, one after another in a closed walk; unit space of the picture, [-1, 1]. */
const WALK: ReadonlyArray<readonly [number, number]> = [[-0.4, -0.42], [0.02, -0.68], [0.4, -0.36], [0.24, 0.02], [-0.12, -0.14], [-0.42, 0.14]];
const PLAY = 2;
const CELLS = WALK.length + PLAY;
const CELL = 160;
const COLS = 4;
const REACH = 0.5;
/** The stand begins here: above it the light belongs to the stone, below it to the caustics. */
const FOOT = 0.42;

const POWER: Record<CrystalDef['rarity'], number> = { COMMON: 0.6, RARE: 0.72, EPIC: 0.86, MYTHIC: 1 };
/** Seconds the light needs for its whole walk, and the spark from one point to the next. */
const ROUND: Record<CrystalDef['rarity'], number> = { COMMON: 4.4, RARE: 3.8, EPIC: 3.2, MYTHIC: 2.7 };
const HOP: Record<CrystalDef['rarity'], number> = { COMMON: 1.5, RARE: 1.15, EPIC: 0.85, MYTHIC: 0.62 };

const sheets = new SpriteCache(8, 8 * CELL * CELL * CELLS);
let web: HTMLCanvasElement | null = null;
let star: HTMLCanvasElement | null = null;
let work: HTMLCanvasElement | null = null;

/** A net of bent light, as water and glass throw it: bright lines round uneven cells. Shared by all stones. */
function causticWeb(): HTMLCanvasElement {
  if (web) return web;
  web = makeCanvas(CELL * 2, CELL);
  const g = web.getContext('2d');
  if (!g) return web;
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = '#FFFFFF';
  for (let k = 0; k < 26; k++) {
    const x = ((k * 61) % (CELL * 2));
    const y = ((k * 37) % CELL);
    const r = 13 + ((k * 17) % 13);
    for (const [wide, a] of [[7, 0.1], [3.4, 0.22], [1.3, 0.6]] as const) {
      g.lineWidth = wide;
      g.globalAlpha = a;
      g.beginPath();
      for (let i = 0; i <= 28; i++) {
        const t = (i / 28) * TAU;
        const q = r * (1 + 0.24 * Math.sin(t * 3 + k) + 0.12 * Math.sin(t * 5 + k * 2.1));
        g.lineTo(x + Math.cos(t) * q * 1.5, y + Math.sin(t) * q * 0.62);
      }
      g.stroke();
    }
  }
  return web;
}

/** A flare with four thin arms and two faint ones. */
function starPicture(): HTMLCanvasElement {
  if (star) return star;
  star = makeCanvas(96, 96);
  const g = star.getContext('2d');
  if (!g) return star;
  const heart = g.createRadialGradient(48, 48, 0, 48, 48, 26);
  heart.addColorStop(0, 'rgba(255,255,255,1)');
  heart.addColorStop(0.2, 'rgba(255,255,255,0.65)');
  heart.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = heart;
  g.fillRect(0, 0, 96, 96);
  g.fillStyle = '#FFFFFF';
  for (const [turn, far, wide, a] of [[0, 47, 3.2, 1], [Math.PI / 2, 40, 3, 1], [Math.PI / 4, 21, 2, 0.6], [-Math.PI / 4, 21, 2, 0.6]] as const) {
    g.save();
    g.translate(48, 48);
    g.rotate(turn);
    g.globalAlpha = a;
    g.beginPath();
    g.moveTo(0, -far);
    g.quadraticCurveTo(wide * 0.3, -wide, wide, 0);
    g.quadraticCurveTo(wide * 0.3, wide, 0, far);
    g.quadraticCurveTo(-wide * 0.3, wide, -wide, 0);
    g.quadraticCurveTo(-wide * 0.3, -wide, 0, -far);
    g.fill();
    g.restore();
  }
  return star;
}

/** Paints the cells from `from` up to `to`. */
function paintCells(ctx: Ctx, c: CrystalDef, art: HTMLImageElement, from: number, to: number): void {
  work ??= makeCanvas(CELL, CELL);
  const w = work.getContext('2d');
  if (!w) return;
  const at = (v: number): number => ((v + 1) / 2) * CELL;
  const tint = rgb(c.color).map((v) => Math.round(v + (255 - v) * 0.5));
  for (let i = from; i < to; i++) {
    const own = i < WALK.length;
    w.globalCompositeOperation = 'source-over';
    w.globalAlpha = 1;
    w.clearRect(0, 0, CELL, CELL);
    w.imageSmoothingQuality = 'high';
    w.drawImage(art, 0, 0, CELL, CELL);
    if (own) {
      // the stone over itself: its bright facets flare, its dark ones stay dark, and that is what makes it a gem
      w.globalCompositeOperation = 'overlay';
      w.drawImage(art, 0, 0, CELL, CELL);
      // and a breath of white in its middle, or a deep red stone would only turn redder
      w.globalCompositeOperation = 'source-atop';
      const [hx, hy] = WALK[i]!;
      const hot = w.createRadialGradient(at(hx), at(hy), 0, at(hx), at(hy), CELL * 0.15);
      hot.addColorStop(0, 'rgba(255,252,240,0.5)');
      hot.addColorStop(1, 'rgba(255,252,240,0)');
      w.fillStyle = hot;
      w.fillRect(0, 0, CELL, CELL);
      w.globalCompositeOperation = 'destination-in';
      const [x, y] = WALK[i]!;
      const pool = w.createRadialGradient(at(x), at(y), 0, at(x), at(y), (REACH * CELL) / 2);
      pool.addColorStop(0, 'rgba(0,0,0,1)');
      pool.addColorStop(0.45, 'rgba(0,0,0,0.62)');
      pool.addColorStop(1, 'rgba(0,0,0,0)');
      w.fillStyle = pool;
      w.fillRect(0, 0, CELL, CELL);
    } else {
      w.globalCompositeOperation = 'source-in';
      w.fillStyle = `rgb(${tint.join(',')})`;
      w.fillRect(0, 0, CELL, CELL);
      w.globalCompositeOperation = 'destination-in';
      w.drawImage(causticWeb(), (i - WALK.length) * CELL * 0.8, 0, CELL, CELL * 0.62, 0, CELL * 0.62, CELL, CELL * 0.38);
    }
    w.globalCompositeOperation = own ? 'destination-out' : 'destination-in';
    const foot = w.createLinearGradient(0, at(FOOT - 0.1), 0, at(FOOT + 0.12));
    foot.addColorStop(0, 'rgba(0,0,0,0)');
    foot.addColorStop(1, 'rgba(0,0,0,1)');
    w.fillStyle = foot;
    w.fillRect(0, 0, CELL, CELL);
    ctx.drawImage(work, (i % COLS) * CELL, Math.floor(i / COLS) * CELL);
  }
}

/** How many cells of a sheet are painted: a slow phone paints it over several frames. */
const painted = new WeakMap<HTMLCanvasElement, number>();
const AT_ONCE = 2;

/** Paint a part of its light ahead of time. True if it had to paint. Without the rendered picture there is none. */
export function warmCrystalLight(c: CrystalDef): boolean {
  const have = sheets.peek(c.id);
  const done = have ? painted.get(have) ?? 0 : 0;
  if (done >= CELLS) return false;
  const art = sprite(`crystal/${c.id}`);
  if (!art) return false;
  if (!star || !web) {
    starPicture();
    causticWeb();
    return true;
  }
  const sheet = sheets.get(c.id, CELL * COLS, CELL * Math.ceil(CELLS / COLS), () => undefined);
  const g = sheet.getContext('2d');
  if (g) paintCells(g, c, art, done, Math.min(CELLS, done + AT_ONCE));
  painted.set(sheet, done + AT_ONCE);
  return true;
}

function cell(ctx: Ctx, sheet: HTMLCanvasElement, i: number, x: number, y: number, size: number, a: number): void {
  if (a < 0.02) return;
  ctx.globalAlpha = a;
  ctx.drawImage(sheet, (i % COLS) * CELL, Math.floor(i / COLS) * CELL, CELL, CELL, x - size / 2, y - size / 2, size, size);
}

/**
 * Lay the living light over a crystal just drawn at (x, y) in a size x size box. It never paints ahead by itself:
 * a crystal that was not warmed simply stays as it is. `power` 0 to 1 fades it in.
 */
export function drawCrystalLight(ctx: Ctx, c: CrystalDef, x: number, y: number, size: number, time: number, power = 1): void {
  const sheet = sheets.peek(c.id);
  if (!sheet || !star || (painted.get(sheet) ?? 0) < CELLS || size < 40 || power <= 0 || reducedMotion()) return;
  const base = ctx.globalAlpha;
  const was = ctx.globalCompositeOperation;
  const force = base * clamp(power) * POWER[c.rarity];
  const own = c.tier * 1.7 + c.slot * 2.3;
  ctx.globalCompositeOperation = 'lighter';
  const n = WALK.length;
  const step = ((time + own) / ROUND[c.rarity]) * n;
  const i = Math.floor(step);
  const k = step - i;
  const f = k * k * (3 - 2 * k);
  cell(ctx, sheet, i % n, x, y, size, force * (1 - f));
  cell(ctx, sheet, (i + 1) % n, x, y, size, force * f);
  // the net on the stand never stands still: its two halves breathe against each other
  const wave = 0.5 + 0.5 * Math.sin(time * 1.5 + own);
  cell(ctx, sheet, n, x, y, size, force * (0.15 + 0.6 * wave));
  cell(ctx, sheet, n + 1, x, y, size, force * (0.75 - 0.6 * wave));
  // the spark: gone from one point, alight on the next
  const tips = CRYSTAL_TIPS[c.id];
  const count = tips && tips.length > 0 ? tips.length : n;
  const hop = (time + own) / HOP[c.rarity];
  const at = Math.floor(hop);
  const life = hop - at;
  const glow = Math.sin(clamp(life / 0.62) * Math.PI);
  if (glow > 0.03) {
    // every other time it lights inside the stone, on the way between two points
    const [px, py] = (tips && tips.length > 0 ? tips : WALK)[(at * 2 + 1) % count]!;
    const deep = at % 2 ? 0.45 : 0.97;
    const s = size * (0.13 + POWER[c.rarity] * 0.1) * (0.5 + 0.5 * glow);
    ctx.globalAlpha = base * clamp(power) * glow;
    ctx.drawImage(star, x + (px * deep * size) / 2 - s / 2, y + ((py * deep - (at % 2 ? 0.12 : 0)) * size) / 2 - s / 2, s, s);
  }
  ctx.globalAlpha = base;
  ctx.globalCompositeOperation = was;
}
