/**
 * Cheap blits for the frame loop. On a slow device the cost of a picture is mostly resampling:
 * a copy that lands pixel for pixel costs a small fraction of one that is scaled, turned or set
 * between pixels, and the empty border round a picture costs as much to resample as the art.
 */
import { SpriteCache, type Ctx } from './geodeUtil';
import { GRID, SPRITE_BOUNDS } from './spriteBounds';
import { spriteUrl } from './sprites';

type Picture = HTMLImageElement | HTMLCanvasElement;

/**
 * Draw `img` into (x, y, w, h). Where that is its own size in device pixels and nothing turns it,
 * it is set on the pixel grid and copied as it is.
 */
export function snapBlit(ctx: Ctx, img: Picture, x: number, y: number, w: number, h: number): void {
  const m = ctx.getTransform?.();
  if (!m || m.b !== 0 || m.c !== 0 || Math.abs(w * m.a - img.width) > 0.75 || Math.abs(h * m.d - img.height) > 0.75) {
    ctx.drawImage(img, x, y, w, h);
    return;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(img, Math.round(m.e + x * m.a), Math.round(m.f + y * m.d));
  ctx.setTransform(m);
}

const copies = new SpriteCache(56, 3_400_000);
const ids = new WeakMap<Picture, number>();
let nextId = 0;

/** `img` resampled once, carefully, to `w` x `h` device pixels, so live draws need not. */
export function scaledCopy(img: Picture, w: number, h: number): HTMLCanvasElement {
  let id = ids.get(img);
  if (id === undefined) ids.set(img, (id = nextId++));
  const cw = Math.max(1, Math.round(w));
  const ch = Math.max(1, Math.round(h));
  return copies.get(`${id}|${cw}x${ch}`, cw, ch, (c) => {
    c.imageSmoothingQuality = 'high';
    c.drawImage(img, 0, 0, cw, ch);
  });
}

/** The part of a picture that has anything in it, as fractions of its sides. */
export interface Bounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const WHOLE: Bounds = { x0: 0, y0: 0, x1: 1, y1: 1 };
const known = new WeakMap<Picture, Bounds>();
let table: Array<[string, Bounds]> | null = null;

/**
 * Looked up by the picture's address in a table made offline (art/sprite_bounds.py): reading its
 * pixels here would force it to be decoded and copied back, in the middle of a break. A picture
 * the table does not know is drawn whole.
 */
export function boundsOf(img: Picture): Bounds {
  let b = known.get(img);
  if (b) return b;
  b = WHOLE;
  const src = img.getAttribute?.('src')?.split('?again')[0];
  if (src) {
    table ??= Object.entries(SPRITE_BOUNDS).flatMap(([name, [x0, y0, x1, y1]]) => {
      const url = spriteUrl(name);
      return url ? [[url, { x0: x0 / GRID, y0: y0 / GRID, x1: x1 / GRID, y1: y1 / GRID }] as [string, Bounds]] : [];
    });
    b = table.find(([url]) => url === src)?.[1] ?? WHOLE;
  }
  known.set(img, b);
  return b;
}

/**
 * `drawImage(img, x, y, w, h)` that skips the empty border. `shape` is the picture that decides
 * where the art is, when `img` was painted over it.
 */
export function drawTrimmed(ctx: Ctx, img: Picture, x: number, y: number, w: number, h: number, shape: Picture = img): void {
  const b = boundsOf(shape);
  const iw = (img as HTMLImageElement).naturalWidth || img.width;
  const ih = (img as HTMLImageElement).naturalHeight || img.height;
  // whole source pixels, and the destination to match, so nothing shifts
  const sx = Math.floor(b.x0 * iw);
  const sy = Math.floor(b.y0 * ih);
  const sw = Math.ceil(b.x1 * iw) - sx;
  const sh = Math.ceil(b.y1 * ih) - sy;
  const m = ctx.getTransform?.();
  const dx = x + (sx / iw) * w;
  const dy = y + (sy / ih) * h;
  if (m && m.b === 0 && m.c === 0 && Math.abs(w * m.a - iw) <= 0.75 && Math.abs(h * m.d - ih) <= 0.75) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(img, sx, sy, sw, sh, Math.round(m.e + x * m.a) + sx, Math.round(m.f + y * m.d) + sy, sw, sh);
    ctx.setTransform(m);
    return;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, (sw / iw) * w, (sh / ih) * h);
}
