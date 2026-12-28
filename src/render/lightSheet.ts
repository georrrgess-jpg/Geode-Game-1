/**
 * Wide soft light, and layers that are mostly empty, painted only where they show. A sheet is cut into tiles once; what
 * lies outside the light's round shapes, or behind the opaque heart of the rock, is never blended.
 */
import type { Ctx } from './fxMath';
import { BOX_TOP } from './geodeSprites';
import { FLOOR } from './geodeShell';
import { ROCK_HEARTS } from './rockHearts';

/** How much of the room's own light round the rock the fire of a streak has taken over (fxAura.ts): 0 to 1. */
export const fire = { light: 0 };

/** A round light on the sheet, in its pixels. */
export interface Round { x: number; y: number; rx: number; ry: number }
/** Is this box, from its left top to its right foot, behind something opaque? */
export type Hides = (x0: number, y0: number, x1: number, y1: number) => boolean;

/** So much of a rock surely hides what is behind it in the moment after a blow, when it is squashed and shakes. */
export const STRUCK = 0.84;
const ROW = 0.1;
const NOTHING: readonly number[] = [];
/** What a standing rock hides, its middle at (x, y) on the sheet and its radius `r` there. `size` is its own look's. */
export function rockHides(shell: string, x: number, y: number, r: number, size: number): Hides {
  const rows = ROCK_HEARTS[shell] ?? NOTHING;
  // a smaller rock stands on the same line as the others
  const drop = FLOOR * (1 - Math.min(1, size));
  const k = Math.min(1, size);
  return (x0, y0, x1, y1) => {
    const [top, foot] = [((y0 - y) / r - drop) / k, ((y1 - y) / r - drop) / k];
    const reach = Math.max(Math.abs(x0 - x), Math.abs(x1 - x)) / r / k;
    const [from, to] = [Math.floor((top + BOX_TOP) / ROW), Math.ceil((foot + BOX_TOP) / ROW)];
    if (from < 0 || to > rows.length) return false;
    for (let i = from; i < to; i++) if (rows[i]! < reach * 100) return false;
    return true;
  };
}

/** Rectangles (x, y, w, h) that together hold every cell for which `full` is true. */
export function tilesWhere(cols: number, rows: number, w: number, h: number, full: (col: number, row: number) => boolean): number[] {
  const out: number[] = [];
  const cw = w / cols;
  const ch = h / rows;
  /** Runs of the row above that may still grow: from, to, where they stand in `out`. */
  let open: Array<[number, number, number]> = [];
  for (let row = 0; row < rows; row++) {
    const now: typeof open = [];
    for (let col = 0; col < cols; col++) {
      if (!full(col, row)) continue;
      const from = col;
      while (col + 1 < cols && full(col + 1, row)) col++;
      const y0 = Math.round(row * ch);
      const y1 = Math.round((row + 1) * ch);
      const above = open.find(([a, b]) => a === from && b === col);
      if (above) {
        out[above[2] + 3] = y1 - out[above[2] + 1]!;
        now.push(above);
      } else {
        const x0 = Math.round(from * cw);
        now.push([from, col, out.length]);
        out.push(x0, y0, Math.round((col + 1) * cw) - x0, y1 - y0);
      }
    }
    open = now;
  }
  return out;
}

const CELLS = 24;
/** The tiles of a sheet with these lights on it, less those that something opaque hides. */
export function lightTiles(w: number, h: number, rounds: readonly Round[], hides: Hides | null): number[] {
  const cw = w / CELLS;
  const ch = h / CELLS;
  return tilesWhere(CELLS, CELLS, w, h, (col, row) => {
    const [x0, y0, x1, y1] = [col * cw, row * ch, (col + 1) * cw, (row + 1) * ch];
    if (hides?.(x0, y0, x1, y1)) return false;
    return rounds.some((r) => {
      const dx = Math.max(x0 - r.x, 0, r.x - x1) / r.rx;
      const dy = Math.max(y0 - r.y, 0, r.y - y1) / r.ry;
      return dx * dx + dy * dy < 0.94; // the last breath of a light is not seen
    });
  });
}

/** The tiles of a sheet, its corner at (x, y) and each of its pixels `size` wide. Edges fall on whole pixels, so no seam shows. */
export function drawTiles(ctx: Ctx, sheet: HTMLCanvasElement, tiles: readonly number[], x: number, y: number, size: number): void {
  const m = ctx.getTransform();
  if (Math.abs(m.b) > 1e-4 || Math.abs(m.c) > 1e-4) {
    ctx.drawImage(sheet, x, y, sheet.width * size, sheet.height * size);
    return;
  }
  const [kx, ky, ox, oy] = [m.a * size, m.d * size, m.a * x + m.e, m.d * y + m.f];
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < tiles.length; i += 4) {
    const [sx, sy, sw, sh] = [tiles[i]!, tiles[i + 1]!, tiles[i + 2]!, tiles[i + 3]!];
    const dx = Math.round(ox + sx * kx);
    const dy = Math.round(oy + sy * ky);
    ctx.drawImage(sheet, sx, sy, sw, sh, dx, dy, Math.round(ox + (sx + sw) * kx) - dx, Math.round(oy + (sy + sh) * ky) - dy);
  }
  ctx.setTransform(m);
}

/** The tiles of a layer that is mostly empty: read from a small copy of it, when it is made. */
export function filledTiles(layer: HTMLCanvasElement): number[] {
  const [cols, rows, fine] = [32, 24, 5];
  const small = document.createElement('canvas');
  small.width = cols * fine;
  small.height = rows * fine;
  const g = small.getContext('2d', { willReadFrequently: true });
  const whole = [0, 0, layer.width, layer.height];
  if (!g) return whole;
  g.imageSmoothingQuality = 'high';
  g.drawImage(layer, 0, 0, small.width, small.height);
  const { data } = g.getImageData(0, 0, small.width, small.height);
  return tilesWhere(cols, rows, layer.width, layer.height, (col, row) => {
    // one point beyond its edges too: the small copy may lose a thin line there
    for (let y = Math.max(0, row * fine - 1); y <= Math.min(small.height - 1, (row + 1) * fine); y++) {
      for (let x = Math.max(0, col * fine - 1); x <= Math.min(small.width - 1, (col + 1) * fine); x++) {
        if (data[(y * small.width + x) * 4 + 3]! > 0) return true;
      }
    }
    return false;
  });
}
