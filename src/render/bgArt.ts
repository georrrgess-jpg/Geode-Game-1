/**
 * The rendered workshop pieces (src/assets/workshop, made by art/workshops.py): what each picture
 * covers, where things sit on the shelf, and the window's outline.
 */
import { type Ctx, type Geo, type Rect, makeCanvas } from './bgPaint';
import { scaledCopy } from './blit';
import { sprite } from './sprites';

/** A picture's extent round its anchor: [left, right, bottom, top], y up, as rendered. */
export type Frame = readonly [number, number, number, number];

export const FRAMES = {
  /** Units of one glass width, anchor at the glass's bottom left. */
  window: [-0.26, 1.26, -0.24, 1.44],
  /** Units of the shelf's width, anchor on the left end of its top. */
  shelf: [-0.14, 1.14, -0.32, 0.64],
  /** Units of the stand's radius, anchor at the middle of its top. */
  plinth: [-1.15, 1.15, -0.47, 0.27],
  /** The rest are in css px at scale 1. Lamps hang from their bulb. */
  lamp: [-56, 56, -44, 48],
  chandelier: [-58, 58, -52, 48],
  props: [-28, 28, -5, 49],
  catHead: [-37, 37, -27, 34],
  catBody: [-28, 28, -28, 24],
  catTail: [-30, 8, -8, 50],
  catPaw: [-12, 12, -12, 12],
  catBasket: [-41, 41, -33, 11],
  sparrow: [-18, 16, -1, 22],
  ivy: [-24, 24, -110, 4],
  wing: [0, 24, -17, 23],
  drop: [-7, 7, -12, 9],
} satisfies Record<string, Frame>;

/** Glass height over glass width. */
export const GLASS_ASPECT = 1.2;

export const art = (name: string): HTMLImageElement | null => sprite(`workshop/${name}`);

/** Draw a piece with its anchor at (x, y), `k` px to the unit. False while it is still loading. */
export function place(
  ctx: Ctx, img: CanvasImageSource | null, f: Frame, x: number, y: number, k: number, ky = k,
): boolean {
  if (!img) return false;
  const [x0, x1, v0, v1] = f;
  const w = (x1 - x0) * k;
  const h = (v1 - v0) * ky;
  // the live pieces (lamp, sparrow, ivy) are drawn every frame: bring each down to size once
  let art: CanvasImageSource = img;
  const m = ctx.getTransform?.();
  if (m && typeof HTMLImageElement !== 'undefined' && img instanceof HTMLImageElement) {
    const scale = Math.round(Math.hypot(m.a, m.b) * 2) / 2;
    if (w * scale < img.naturalWidth * 0.95) art = scaledCopy(img, w * scale, h * scale);
  }
  ctx.drawImage(art, x + x0 * k, y - v1 * ky, w, h);
  return true;
}

const tints = new Map<string, HTMLCanvasElement>();

/** A clear or pearl piece washed with a colour, cached. */
export function tinted(name: string, color: string): HTMLCanvasElement | null {
  const key = `${name}|${color}`;
  let c = tints.get(key);
  if (!c) {
    const img = art(name);
    if (!img) return null;
    const [canvas, ctx] = makeCanvas(img.naturalWidth, img.naturalHeight, 1);
    ctx.drawImage(img, 0, 0);
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(img, 0, 0);
    // put the sparkle back into the highlights
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.22;
    ctx.drawImage(img, 0, 0);
    tints.set(key, (c = canvas));
  }
  return c;
}

/** Every picture one era's room is baked from. */
export const roomPieces = (era: number): string[] => [
  ...['wall', 'view', 'window', 'shelf', 'bench', 'plinth', 'props'].map((n) => `${n}-${era}`), 'scraps', 'drop',
];

/** Outline of the glass, grown by `grow` px on every side. */
export function glassPath(ctx: Ctx, r: Rect, era: number, grow = 0): void {
  const x = r.x - grow;
  const y = r.y - grow;
  const w = r.w + grow * 2;
  const h = r.h + grow * 2;
  ctx.beginPath();
  if (era < 2) {
    ctx.rect(x, y, w, h);
    return;
  }
  const rise = Math.min(w * 0.5, h * 0.42);
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + rise);
  if (era === 5) {
    ctx.bezierCurveTo(x, y + rise * 0.45, x + w * 0.3, y + rise * 0.22, x + w / 2, y);
    ctx.bezierCurveTo(x + w * 0.7, y + rise * 0.22, x + w, y + rise * 0.45, x + w, y + rise);
  } else {
    ctx.ellipse(x + w / 2, y + rise, w / 2, rise, 0, Math.PI, Math.PI * 2);
  }
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
}

/** Where the shelf picture goes: its left end, top line and width. */
export function shelfSpot(g: Geo): { x: number; y: number; u: number } {
  const { x0, x1, y } = g.shelf;
  const u = Math.min(x1 - x0, 128 * g.s);
  return { x: (x0 + x1 - u) / 2, y, u };
}

/** The three places on the shelf, left to right. */
export function slots(g: Geo): [number, number, number] {
  const { x, u } = shelfSpot(g);
  return [x + u * 0.17, x + u * 0.5, x + u * 0.83];
}

/** Wick tips of the candles that burn on this era's shelf: x, y and flame size. */
export function flames(g: Geo, era: number): Array<[number, number, number]> {
  const [, mid] = slots(g);
  const { y, u } = shelfSpot(g);
  if (era === 0) return [[mid, y - 0.25 * u, u / 120]];
  if (era === 3) {
    const k = u / 155;
    return [[mid - 0.115 * u, y - 0.305 * u, k], [mid, y - 0.385 * u, k * 1.05], [mid + 0.115 * u, y - 0.305 * u, k]];
  }
  return [];
}

/** Centre of the dial of the brass clock; `k` is a tenth of its radius. */
export function clockCentre(g: Geo): { x: number; y: number; k: number } {
  const { y, u } = shelfSpot(g);
  return { x: slots(g)[1], y: y - 0.21 * u, k: u * 0.0093 };
}
