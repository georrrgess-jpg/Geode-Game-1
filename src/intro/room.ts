/**
 * The player's own workshop, drawn in layers: the place they work in through the open window, the room
 * with the shelf of their best crystals, and the bench. The film's second half and the title share it.
 *
 * Both pictures of a set were taken by one camera (art/title.py), so everything here is a share of the
 * whole picture. `unit` is one unit of the model: sizes of things standing in the room are given in it.
 */
import { placeLook } from '../render/bgPlace';
import { sprite } from '../render/sprites';
import { canvasOf, clamp, glow, shaft, twinkle, type Ctx } from './scene';

interface RoomShape {
  room: string;
  bench: string;
  /** Pixels of the whole picture, and how many units it is wide. */
  w: number;
  h: number;
  units: number;
  /** Where the bench picture begins, down the whole one. */
  benchTop: number;
  /** The open window: left, top, right, bottom. */
  hole: readonly [number, number, number, number];
  /** Foot of the crystals on the shelf: first and last, and the row. */
  cups: readonly [number, number, number];
  /** Where a stone stands on its pad. */
  pad: readonly [number, number];
  lamp: readonly [number, number];
}

const TALL: RoomShape = {
  room: 'intro/title_room', bench: 'intro/title_bench', w: 1080, h: 1920, units: 5.4, benchTop: 0.535,
  hole: [0.1556, 0.3896, 0.8444, 0.6104], cups: [0.1952, 0.8048, 0.3074], pad: [0.5, 0.694], lamp: [0.115, 0.42],
};
const WIDE: RoomShape = {
  room: 'intro/title_wide-room', bench: 'intro/title_wide-bench', w: 1760, h: 880, units: 16, benchTop: 0.46,
  hole: [0.5656, 0.2313, 0.8844, 0.525], cups: [0.5926, 0.8727, 0.1323], pad: [0.7614, 0.6313], lamp: [0.519, 0.24],
};
/** Places on the shelf. One in the middle is kept for the crystal of the great geode. */
export const CUPS = 6;
export const HEART_CUP = 2;
/** Its foot and its top, down the picture. */
export const HEART = { foot: 0.97, top: 0.027 } as const;

/** The width of its picture on the shelf: larger than the rest, and clear of a logo that ends at `under`. */
export const heartSize = (r: Room, under: number): number =>
  Math.min(crystalSize(r) * 1.45, (atY(r, r.shape.cups[2]) - under - AIR) / (HEART.foot - HEART.top));
const AIR = 12;
/** On a short screen the logo comes down close to the shelf. */
const crystalSize = (r: Room): number => r.unit * (r.shape === WIDE ? 0.66 : r.h < r.w * 1.95 ? 0.51 : 0.58);

/** How far the picture reaches over every edge of the screen, so that it can slide about for depth. */
const PAD = 16;

export interface Room {
  shape: RoomShape;
  w: number;
  h: number;
  /** The whole picture on the screen, when nothing has moved. */
  x: number;
  y: number;
  pw: number;
  ph: number;
  unit: number;
  view: HTMLCanvasElement | null;
  tier: number;
}

export function fitRoom(w: number, h: number): Room {
  const shape = w > h * 1.1 ? WIDE : TALL;
  const k = Math.max((w + PAD * 2) / shape.w, (h + PAD * 2) / shape.h);
  const pw = shape.w * k;
  const ph = shape.h * k;
  // on a side-lying screen that shows less of the room, keep the window in it
  const x = shape === WIDE ? clamp((w - pw) * 0.5, w + PAD - pw, -PAD) : (w - pw) / 2;
  return { shape, w, h, x, y: (h - ph) * (shape === WIDE ? 0.35 : 0.5), pw, ph, unit: pw / shape.units, view: null, tier: 0 };
}

export const atX = (r: Room, u: number): number => r.x + u * r.pw;
export const atY = (r: Room, v: number): number => r.y + v * r.ph;
export const cupX = (r: Room, i: number): number => atX(r, r.shape.cups[0] + ((r.shape.cups[1] - r.shape.cups[0]) * i) / (CUPS - 1));

/** The place pictures: below their awning, down to where their near ground ends. */
const PIC = { w: 780, top: 122, foot: 700 };

/** Paints the place beyond the window, a third of its size and so a little soft: it is far away. Once, before a tap. */
export function bakeView(r: Room, tier: number): void {
  const img = sprite(`place/${tier}-back`);
  if (r.view && r.tier === tier) return;
  const [l, t, rt, b] = r.shape.hole;
  const w = (rt - l) * r.pw + PAD * 2;
  const h = (b - t) * r.ph + PAD * 2;
  const c = canvasOf(w * 0.8, h * 0.8);
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  const { fallback } = placeLook(tier);
  if (img) {
    const cut = Math.min(PIC.w, ((PIC.foot - PIC.top) * w) / h);
    const down = (cut * h) / w;
    g.drawImage(img, (PIC.w - cut) * 0.35, PIC.top + (PIC.foot - PIC.top - down) * 0.3, cut, down, 0, 0, c.width, c.height);
  } else {
    const sky = g.createLinearGradient(0, 0, 0, c.height);
    fallback.forEach((f, i) => sky.addColorStop(Math.min(1, i / (fallback.length - 1)), f));
    g.fillStyle = sky;
    g.fillRect(0, 0, c.width, c.height);
  }
  // the air between here and there
  g.fillStyle = 'rgba(255,232,190,0.1)';
  g.fillRect(0, 0, c.width, c.height);
  if (img) {
    r.view = c;
    r.tier = tier;
  } else r.view ??= c;
}

export interface RoomLook {
  time: number;
  /** Touch parallax, -1 to 1 each way. */
  tilt: { x: number; y: number };
  calm: boolean;
  /** 1 as it is; less darkens the room round the stone. */
  light: number;
  /** Fewer flourishes on a phone that struggles. */
  lean: boolean;
  /** The lower edge of the logo, in px: what stands on the shelf keeps clear of it. */
  under: number;
  /** Px the bench and what stands on it is knocked about. */
  rattle: number;
}

/** Travel of the three layers under a finger, in px. */
export const FAR = 6;
export const MID = 10;
export const NEAR = 14;

/** Places with an open sky have birds in it. */
const BIRDS = new Set([1, 2, 3, 9]);

/** Everything behind the bench: the view, the birds, the room, and the crystals on the shelf. */
export function drawFar(ctx: Ctx, r: Room, look: RoomLook, crystals: readonly (string | null)[], ringing: (cup: number) => number): void {
  const { shape } = r;
  const { time, tilt, calm } = look;
  const before = ctx.globalAlpha;
  ctx.globalAlpha = before * look.light;
  const mx = tilt.x * MID;
  const my = tilt.y * MID * 0.6;
  const [l, t, rt, b] = shape.hole;
  const x0 = atX(r, l);
  const y0 = atY(r, t);
  const vw = (rt - l) * r.pw;
  const vh = (b - t) * r.ph;
  if (r.view) ctx.drawImage(r.view, x0 - PAD + tilt.x * FAR, y0 - PAD + tilt.y * FAR * 0.6, vw + PAD * 2, vh + PAD * 2);
  if (!calm && BIRDS.has(r.tier)) {
    ctx.strokeStyle = 'rgba(60,34,24,0.75)';
    ctx.lineWidth = Math.max(1, r.unit * 0.022);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const k = (time * 0.035 + i * 0.04 + 0.2) % 1;
      const bx = x0 + k * vw;
      const by = y0 + vh * (0.24 + 0.07 * Math.sin(k * 9 + i) + (i % 2) * 0.07);
      const s = r.unit * (0.09 - i * 0.012);
      const flap = Math.sin(time * 7 + i * 2) * s * 0.6;
      ctx.moveTo(bx - s, by - flap);
      ctx.quadraticCurveTo(bx - s * 0.4, by - s * 0.3, bx, by);
      ctx.quadraticCurveTo(bx + s * 0.4, by - s * 0.3, bx + s, by - flap);
    }
    ctx.stroke();
  }
  const room = sprite(shape.room);
  if (room) ctx.drawImage(room, r.x + mx, r.y + my, r.pw, r.ph);
  else paintPlain(ctx, r, mx, my);

  // the shelf
  const foot = atY(r, shape.cups[2]) + my;
  const size = crystalSize(r);
  const big = heartSize(r, look.under);
  const lit = calm ? -1 : Math.floor(time * 0.7) % (CUPS * 2);
  for (let i = 0; i < CUPS; i++) {
    const name = crystals[i];
    const img = name ? sprite(name) : null;
    if (!img) continue;
    const x = cupX(r, i) + mx;
    const ring = ringing(i);
    const heart = i === HEART_CUP;
    const s = (heart ? big : size) * (1 + ring * (heart ? 0.05 : 0.16));
    if (heart) {
      // the light it keeps inside falls on the shelf and the wall behind
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, x, foot - s * 0.42, s * 0.78, '110,240,215', 0.42 + (calm ? 0 : 0.1 * Math.sin(time * 1.6)));
      ctx.restore();
    }
    ctx.drawImage(img, x - s / 2, foot - s * (heart ? HEART.foot : 0.96), s, s);
    if (lit === i || ring > 0) {
      const a = Math.max(ring, lit === i ? Math.sin(((time * 0.7) % 1) * Math.PI) : 0);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      twinkle(ctx, x - s * 0.12, foot - s * 0.62, s * 0.34 * a, '#FFFFFF', a);
      ctx.restore();
    }
  }
  if (look.light >= 1 && !look.lean) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // the lamp breathes, and daylight leans in from the upper left
    const flicker = calm ? 0.5 : 0.5 + 0.28 * Math.sin(time * 2.1) + 0.12 * Math.sin(time * 7.3);
    glow(ctx, atX(r, shape.lamp[0]) + mx, atY(r, shape.lamp[1]) + my, r.unit * 0.95, '255,196,96', 0.2 + flicker * 0.16);
    ctx.translate(x0 + vw * 0.2 + mx, y0);
    ctx.rotate(-0.42);
    shaft(ctx, 0, 0, vh * 1.75, vw * 0.34, 0.2 + (calm ? 0 : 0.06 * Math.sin(time * 0.5)));
    ctx.restore();
  }
  ctx.globalAlpha = before;
}

export function drawBench(ctx: Ctx, r: Room, look: RoomLook): void {
  const img = sprite(r.shape.bench);
  const x = r.x + look.tilt.x * NEAR;
  const y = atY(r, r.shape.benchTop) + look.tilt.y * NEAR * 0.6 + look.rattle;
  const h = r.ph * (1 - r.shape.benchTop);
  const before = ctx.globalAlpha;
  ctx.globalAlpha = before * look.light;
  if (img) ctx.drawImage(img, x, y, r.pw, h);
  else {
    ctx.fillStyle = '#9C5A2A';
    ctx.fillRect(x, atY(r, 0.64), r.pw, r.ph * 0.17);
    ctx.fillStyle = '#5C2F17';
    ctx.fillRect(x, atY(r, 0.81), r.pw, r.ph * 0.25);
  }
  ctx.globalAlpha = before;
}

/** The room in flat colours, for when its picture is missing. */
function paintPlain(ctx: Ctx, r: Room, dx: number, dy: number): void {
  const [l, t, rt, b] = r.shape.hole;
  const x = r.x + dx;
  const y = r.y + dy;
  ctx.fillStyle = '#5C2F17';
  ctx.fillRect(x, y, r.pw, t * r.ph);
  ctx.fillRect(x, y + b * r.ph, r.pw, (1 - b) * r.ph);
  ctx.fillRect(x, y + t * r.ph, l * r.pw, (b - t) * r.ph);
  ctx.fillRect(x + rt * r.pw, y + t * r.ph, (1 - rt) * r.pw, (b - t) * r.ph);
  ctx.fillStyle = '#D8924A';
  ctx.fillRect(x + (l - 0.05) * r.pw, y + r.shape.cups[2] * r.ph, (rt - l + 0.1) * r.pw, r.unit * 0.16);
}

/** A soft shadow on the bench. */
export function shadowAt(ctx: Ctx, x: number, y: number, r: number, alpha: number): void {
  glow(ctx, x, y, r, '20,8,4', alpha, 0.24);
}
