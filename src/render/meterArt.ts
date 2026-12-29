/**
 * The pictures of the timing meter, each painted once and kept: a brass and enamel housing, the coals
 * that light up under a streak, the glass, the lit greens, the jewelled pointer and the light of a blow.
 * src/game/timingBar.ts lays them down and moves them.
 */
import { displayFont } from '../shared/theme';
import type { Zones } from '../shared/types';
import { coinSprite } from './fxSprites';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** Space between the meter's end and the travel of the marker. */
export const EDGE = 9;
/** Sprite bleed round the channel, for the frame, its end caps, its shadow and its glow. */
export const PAD = 28;
/** How far the end caps reach past the frame. */
export const CAP = 9;
/** The enamelled brass frame round the channel, thinner on a short stage. */
export const bezelOf = (h: number): number => h * 0.25;
/** How far the Perfect window stands proud of the channel, above and below. */
export const PROUD = 6;
/** Gold mount and dark rim round the window. */
export const WINDOW_PAD = 6;
/** Room for the light round a lit window. */
export const HALO_PAD = 16;

export function capsule(ctx: Ctx, x: number, y: number, w: number, h: number, r = h / 2): void {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  addCapsule(ctx, x, y, w, h, k);
}

function addCapsule(ctx: Ctx, x: number, y: number, w: number, h: number, k: number): void {
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}

/** A plate with its corners cut off, like a cast fitting. */
function plate(ctx: Ctx, x: number, y: number, w: number, h: number, c: number): void {
  ctx.beginPath();
  ctx.moveTo(x + c, y);
  ctx.lineTo(x + w - c, y);
  ctx.lineTo(x + w, y + c);
  ctx.lineTo(x + w, y + h - c);
  ctx.lineTo(x + w - c, y + h);
  ctx.lineTo(x + c, y + h);
  ctx.lineTo(x, y + h - c);
  ctx.lineTo(x, y + c);
  ctx.closePath();
}

function diamond(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x - w, y);
  ctx.closePath();
}

/** A faceted jewel in a gold claw: the meter's studs. */
export function jewel(ctx: Ctx, x: number, y: number, w: number, h: number, light: string, base: string, deep: string): void {
  diamond(ctx, x, y, w + 2, h + 2);
  ctx.fillStyle = '#4A2305';
  ctx.fill();
  diamond(ctx, x, y, w + 1, h + 1);
  ctx.fillStyle = '#FFD567';
  ctx.fill();
  const facet = (pts: Array<[number, number]>, fill: string): void => {
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i ? ctx.lineTo(x + px * w, y + py * h) : ctx.moveTo(x + px * w, y + py * h)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  facet([[0, -0.78], [-0.78, 0], [0, 0]], light);
  facet([[0, -0.78], [0.78, 0], [0, 0]], base);
  facet([[-0.78, 0], [0, 0.78], [0, 0]], base);
  facet([[0.78, 0], [0, 0.78], [0, 0]], deep);
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(x - w * 0.24, y - h * 0.24, Math.max(0.7, w * 0.14), 0, TAU);
  ctx.fill();
}

/** A gradient from evenly spaced or placed colours. */
function blend(g: CanvasGradient, stops: ReadonlyArray<readonly [number, string]>): CanvasGradient {
  for (const [at, color] of stops) g.addColorStop(at, color);
  return g;
}
const down = (ctx: Ctx, y0: number, y1: number, stops: ReadonlyArray<readonly [number, string]>): CanvasGradient =>
  blend(ctx.createLinearGradient(0, y0, 0, y1), stops);

/** Polished brass, lit from above, with the dark line of the horizon in it. */
export const brass = (ctx: Ctx, y0: number, y1: number): CanvasGradient =>
  down(ctx, y0, y1, [[0, '#FFF9D2'], [0.16, '#FFD968'], [0.46, '#E09A1E'], [0.54, '#A86208'], [0.8, '#F0B238'], [1, '#7A4406']]);

/** Peacock enamel fired onto the brass. */
const enamel = (ctx: Ctx, y0: number, y1: number): CanvasGradient =>
  down(ctx, y0, y1, [[0, '#6FE9EE'], [0.12, '#1C9DB4'], [0.5, '#0B5C7C'], [0.88, '#0A4766'], [1, '#2FB2C4']]);

/** A slotted brass screw. */
function screw(ctx: Ctx, x: number, y: number, r: number, turn: number): void {
  const dot = (dx: number, dy: number, rr: number, fill: string | CanvasGradient): void => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(x + dx, y + dy, rr, 0, TAU);
    ctx.fill();
  };
  dot(0, 0.6, r + 1, 'rgba(4,20,30,0.8)');
  dot(0, 0, r, blend(ctx.createLinearGradient(x - r, y - r, x + r, y + r), [[0, '#FFF6C4'], [0.45, '#F0B63C'], [1, '#8A4F08']]));
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.fillStyle = '#5B2E04';
  ctx.fillRect(-r * 0.78, -0.55, r * 1.56, 1.1);
  ctx.fillStyle = 'rgba(255,248,205,0.75)';
  ctx.fillRect(-r * 0.7, 0.55, r * 1.4, 0.5);
  ctx.restore();
}

export function makeSprite(w: number, h: number, dpr: number, paint: (ctx: Ctx) => void, into?: HTMLCanvasElement): HTMLCanvasElement {
  const c = into ?? document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w * dpr));
  c.height = Math.max(1, Math.ceil(h * dpr));
  const ctx = c.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  paint(ctx);
  return c;
}

// ------------------------------------------------------------------ housing

const FRAME_ROUND = 11;

/** One end of the housing: a cast brass fitting with two rivets, lapped by the frame. */
function endCap(ctx: Ctx, end: number, y: number, h: number, side: number): void {
  const top = y - 2.5;
  const tall = h + 5;
  const wide = CAP + 14;
  const x = side < 0 ? end - CAP : end - 14;
  plate(ctx, x - 1.4, top - 1.4, wide + 2.8, tall + 2.8, 8);
  ctx.fillStyle = '#2A1203';
  ctx.fill();
  plate(ctx, x, top, wide, tall, 7.4);
  ctx.fillStyle = brass(ctx, top, top + tall);
  ctx.fill();
  // a sunk panel, so the fitting has an edge
  plate(ctx, x + 2.2, top + 2.2, wide - 4.4, tall - 4.4, 6.2);
  ctx.fillStyle = down(ctx, top, top + tall, [[0, '#8E5208'], [0.5, '#C98518'], [1, '#FFD76A']]);
  ctx.fill();
  plate(ctx, x + 3, top + 3, wide - 6, tall - 6, 5.8);
  ctx.fillStyle = brass(ctx, top - 4, top + tall + 6);
  ctx.fill();
  for (const at of [top + 7.2, top + tall - 7.2]) {
    const rx = end + side * (CAP * 0.42);
    ctx.fillStyle = '#5B2E04';
    ctx.beginPath();
    ctx.arc(rx, at + 0.5, 2.1, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#FFEFA8';
    ctx.beginPath();
    ctx.arc(rx - 0.2, at - 0.1, 1.4, 0, TAU);
    ctx.fill();
  }
}

/** The empty meter. The greens are pieces of their own, laid in it wherever the rock's pattern puts them. */
export function paintHousing(ctx: Ctx, w: number, h: number): void {
  const x = PAD;
  const y = PAD;
  const B = bezelOf(h);
  const fx = x - B;
  const fy = y - B;
  const fw = w + B * 2;
  const fh = h + B * 2;

  // soft shadow on the bench (cheap passes, no blur)
  for (const [grow, dy, a] of [[8, 7, 0.1], [5, 6, 0.16], [2, 4, 0.3]] as const) {
    ctx.fillStyle = `rgba(24,8,2,${a})`;
    capsule(ctx, fx - CAP - grow + 2, fy + dy - grow / 2, fw + (CAP + grow - 2) * 2, fh + grow, FRAME_ROUND + grow);
    ctx.fill();
  }
  endCap(ctx, fx, fy, fh, -1);
  endCap(ctx, fx + fw, fy, fh, 1);

  // the frame: brass rim, enamel, brass lip
  capsule(ctx, fx - 1.4, fy - 1.4, fw + 2.8, fh + 2.8, FRAME_ROUND + 1.4);
  ctx.fillStyle = '#2A1203';
  ctx.fill();
  capsule(ctx, fx, fy, fw, fh, FRAME_ROUND);
  ctx.fillStyle = brass(ctx, fy, fy + fh);
  ctx.fill();
  // polished: the lamps of the workshop stand in it as soft bright places
  ctx.save();
  capsule(ctx, fx, fy, fw, fh, FRAME_ROUND);
  ctx.clip();
  for (const [at, wide, a] of [[0.12, 0.1, 0.75], [0.33, 0.05, 0.5], [0.72, 0.13, 0.7], [0.9, 0.04, 0.5]] as const) {
    const sx = fx + fw * at;
    const sw = fw * wide;
    ctx.fillStyle = blend(ctx.createLinearGradient(sx - sw, 0, sx + sw, 0), [[0, 'rgba(255,255,235,0)'], [0.5, `rgba(255,255,235,${a})`], [1, 'rgba(255,255,235,0)']]);
    ctx.fillRect(sx - sw, fy, sw * 2, fh);
  }
  ctx.restore();
  // one fine line of enamel let into it
  capsule(ctx, fx + 3.1, fy + 3.1, fw - 6.2, fh - 6.2, FRAME_ROUND - 3.1);
  ctx.fillStyle = '#4A2202';
  ctx.fill();
  capsule(ctx, fx + 3.6, fy + 3.6, fw - 7.2, fh - 7.2, FRAME_ROUND - 3.6);
  ctx.fillStyle = enamel(ctx, fy + 2, fy + fh - 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  capsule(ctx, fx + 10, fy + 0.9, fw - 20, 0.9);
  ctx.fill();

  // the lip turns inwards: dark above, bright below, so the channel lies deep
  capsule(ctx, x - 1.9, y - 1.9, w + 3.8, h + 3.8);
  ctx.fillStyle = down(ctx, y - 2, y + h + 2, [[0, '#7A4406'], [0.4, '#C98518'], [0.75, '#FFD45C'], [1, '#FFF6C4']]);
  ctx.fill();
  capsule(ctx, x - 0.5, y - 0.5, w + 1, h + 1);
  ctx.fillStyle = '#0B0506';
  ctx.fill();
  capsule(ctx, x, y, w, h);
  ctx.fillStyle = down(ctx, y, y + h, [[0, '#010A10'], [0.45, '#04202B'], [1, '#0D4A59']]);
  ctx.fill();

  ctx.save();
  capsule(ctx, x, y, w, h);
  ctx.clip();
  // an engraved scale along both edges
  const travel = w - EDGE * 2;
  for (let i = 1; i < 24; i++) {
    const major = i % 6 === 0;
    const tx = x + EDGE + (travel * i) / 24;
    const long = major ? h * 0.24 : h * 0.13;
    ctx.fillStyle = major ? 'rgba(160,240,245,0.6)' : 'rgba(140,220,230,0.32)';
    ctx.fillRect(tx - 0.5, y + 1, 1, long);
    ctx.fillRect(tx - 0.5, y + h - 1 - long, 1, long);
  }
  // the lip's shadow falls into the channel
  ctx.fillStyle = down(ctx, y, y + 9, [[0, 'rgba(0,4,8,0.85)'], [1, 'rgba(0,4,8,0)']]);
  ctx.fillRect(x, y, w, 9);
  for (const side of [0, 1]) {
    const from = side ? x + w : x;
    ctx.fillStyle = blend(ctx.createLinearGradient(from, 0, from + (side ? -22 : 22), 0), [[0, 'rgba(0,4,8,0.7)'], [1, 'rgba(0,4,8,0)']]);
    ctx.fillRect(side ? x + w - 22 : x, y, 22, h);
  }
  ctx.fillStyle = 'rgba(140,240,250,0.4)';
  ctx.fillRect(x + h / 2, y + h - 1.3, w - h, 0.9);
  ctx.restore();

  // screws in the four corners the round channel leaves free
  const s = h / 2 - (h / 2 + 1.9 + B * 0.5) * Math.SQRT1_2;
  const r = B * 0.36;
  screw(ctx, x + s, y + s, r, 0.6);
  screw(ctx, x + w - s, y + s, r, -0.9);
  screw(ctx, x + s, y + h - s, r, -0.4);
  screw(ctx, x + w - s, y + h - s, r, 1.1);

  jewel(ctx, fx - 0.5, y + h / 2, 6.5, h * 0.32, '#C6FFF6', '#1FC0C8', '#07506A');
  jewel(ctx, fx + fw + 0.5, y + h / 2, 6.5, h * 0.32, '#C6FFF6', '#1FC0C8', '#07506A');
}

/** The same frame with its enamel gone to coals: laid over it as strongly as the streak is hot. */
export function paintEmber(ctx: Ctx, w: number, h: number): void {
  const x = PAD;
  const y = PAD;
  const B = bezelOf(h);
  const fx = x - B;
  const fy = y - B;
  const fw = w + B * 2;
  const fh = h + B * 2;
  // the heat round it, outside the frame only
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w + PAD * 2, h + PAD * 2);
  addCapsule(ctx, fx, fy, fw, fh, FRAME_ROUND);
  ctx.clip('evenodd');
  for (const [lw, a] of [[34, 0.06], [25, 0.09], [17, 0.13], [10, 0.22], [5, 0.4]] as const) {
    ctx.strokeStyle = `rgba(255,120,24,${a})`;
    ctx.lineWidth = lw;
    capsule(ctx, fx, fy, fw, fh, FRAME_ROUND);
    ctx.stroke();
  }
  ctx.restore();

  // the enamel itself
  ctx.save();
  ctx.beginPath();
  addCapsule(ctx, fx + 1.9, fy + 1.9, fw - 3.8, fh - 3.8, FRAME_ROUND - 1.9);
  addCapsule(ctx, x - 1.9, y - 1.9, w + 3.8, h + 3.8, h / 2 + 1.9);
  ctx.clip('evenodd');
  ctx.fillStyle = down(ctx, fy, fy + fh, [[0, '#FFE27A'], [0.12, '#FF9A24'], [0.5, '#E0380C'], [0.86, '#FF7A18'], [1, '#FFD45C']]);
  ctx.fillRect(fx, fy, fw, fh);
  // coals: brighter and darker lumps, always in the same places
  for (let i = 0; i < 64; i++) {
    const u = (i * 0.6180339) % 1;
    const px = fx + u * fw;
    const py = i % 2 ? fy + B * 0.55 : fy + fh - B * 0.55;
    const hot = i % 3 !== 0;
    const rr = 5 + ((i * 7) % 5);
    const g = ctx.createRadialGradient(px, py, 0, px, py, rr);
    g.addColorStop(0, hot ? 'rgba(255,206,72,0.6)' : 'rgba(120,14,0,0.7)');
    g.addColorStop(1, hot ? 'rgba(255,200,70,0)' : 'rgba(110,10,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - rr, py - rr, rr * 2, rr * 2);
  }
  ctx.restore();

  // and what it throws into the channel
  ctx.save();
  capsule(ctx, x, y, w, h);
  ctx.clip();
  ctx.fillStyle = down(ctx, y, y + h, [[0, 'rgba(255,120,24,0.5)'], [0.34, 'rgba(255,90,10,0.08)'], [0.6, 'rgba(255,90,10,0.12)'], [1, 'rgba(255,140,30,0.75)']]);
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

/** The glass over the channel: a bright band above, two slanted reflections. It lies over the amber. */
export function paintGlass(ctx: Ctx, w: number, h: number): void {
  ctx.save();
  capsule(ctx, 0.5, 0.5, w - 1, h - 1);
  ctx.clip();
  ctx.fillStyle = down(ctx, 1, h * 0.46, [[0, 'rgba(255,255,255,0.46)'], [1, 'rgba(255,255,255,0.05)']]);
  capsule(ctx, 5, 1.6, w - 10, h * 0.36);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  for (const [at, wide] of [[0.09, 15], [0.09 + 22 / w, 5], [0.84, 9]] as const) {
    const sx = w * at;
    ctx.beginPath();
    ctx.moveTo(sx + h * 0.4, 0);
    ctx.lineTo(sx + h * 0.4 + wide, 0);
    ctx.lineTo(sx + wide - h * 0.2, h);
    ctx.lineTo(sx - h * 0.2, h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// ------------------------------------------------------------------ the greens

/** GOOD: amber enamel in a brass cell, lit from behind. Its picture is exactly as wide as its zone. */
export function paintBand(ctx: Ctx, w: number, h: number): void {
  const r = Math.min(h / 2 - 2, 10);
  capsule(ctx, 0, 1.6, w, h - 3.2, r);
  ctx.fillStyle = '#2A0E02';
  ctx.fill();
  capsule(ctx, 0.9, 2.5, w - 1.8, h - 5, r - 0.9);
  ctx.fillStyle = brass(ctx, 2, h - 2);
  ctx.fill();
  ctx.save();
  capsule(ctx, 2.3, 3.9, w - 4.6, h - 7.8, r - 2.3);
  ctx.fillStyle = down(ctx, 4, h - 4, [[0, '#FFDF7E'], [0.3, '#FFB02A'], [0.75, '#EC720A'], [1, '#FFB84A']]);
  ctx.fill();
  ctx.clip();
  // engraved rays show through the enamel
  ctx.fillStyle = 'rgba(120,40,0,0.16)';
  for (let i = -h; i < w; i += 7) {
    ctx.beginPath();
    ctx.moveTo(i + h * 0.5, 0);
    ctx.lineTo(i + h * 0.5 + 2.6, 0);
    ctx.lineTo(i + 2.6, h);
    ctx.lineTo(i, h);
    ctx.closePath();
    ctx.fill();
  }
  const lamp = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  lamp.addColorStop(0, 'rgba(255,250,200,0.75)');
  lamp.addColorStop(1, 'rgba(255,214,110,0)');
  ctx.translate(w / 2, h * 0.56);
  ctx.scale(w * 0.5, h * 0.5);
  ctx.fillStyle = lamp;
  ctx.fillRect(-1, -1.2, 2, 2.4);
  ctx.restore();
}

/** The amber with its lamp turned up, laid over it while a tap would earn a Good. */
export function paintBandLit(ctx: Ctx, w: number, h: number): void {
  const r = Math.min(h / 2 - 2, 10);
  capsule(ctx, 2, 3.6, w - 4, h - 7.2, r - 2);
  ctx.fillStyle = down(ctx, 4, h - 4, [[0, 'rgba(255,252,220,0.9)'], [0.5, 'rgba(255,214,90,0.65)'], [1, 'rgba(255,244,190,0.85)']]);
  ctx.fill();
  capsule(ctx, 1.1, 2.7, w - 2.2, h - 5.4, r - 1.1);
  ctx.strokeStyle = '#FFFBE0';
  ctx.lineWidth = 2;
  ctx.stroke();
}

/**
 * PERFECT is a raised window of vivid green in a gold mount, taller than the rest of the meter, so
 * the place to hit reads at a glance. Its width is the zone's own: nothing here changes the odds.
 */
export function paintWindow(ctx: Ctx, w: number, h: number, z: Zones, travel: number): void {
  const x = WINDOW_PAD;
  const y = WINDOW_PAD;
  const tall = h + PROUD * 2;
  const mid = x + w / 2;
  ctx.fillStyle = 'rgba(10,4,0,0.35)';
  capsule(ctx, x - 5, y - 2, w + 10, tall + 7.5, 10);
  ctx.fill();
  ctx.fillStyle = '#1E0C02';
  capsule(ctx, x - 4.4, y - 3.4, w + 8.8, tall + 6.8, 9);
  ctx.fill();
  ctx.fillStyle = brass(ctx, y - 2, y + tall + 2);
  capsule(ctx, x - 3, y - 2, w + 6, tall + 4, 8);
  ctx.fill();
  ctx.fillStyle = '#0A3A0C';
  capsule(ctx, x - 0.6, y + 0.4, w + 1.2, tall - 0.8, 5.6);
  ctx.fill();
  ctx.save();
  capsule(ctx, x, y + 1, w, tall - 2, 5);
  ctx.fillStyle = down(ctx, y + 1, y + tall - 1, [[0, '#E4FF6E'], [0.26, '#74F024'], [0.7, '#12AE22'], [1, '#52E43C']]);
  ctx.fill();
  ctx.clip();
  // the lamp behind it
  ctx.save();
  const lamp = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  lamp.addColorStop(0, 'rgba(244,255,150,0.85)');
  lamp.addColorStop(1, 'rgba(160,255,60,0)');
  ctx.translate(mid, y + tall * 0.52);
  ctx.scale(Math.max(w * 0.55, 10), tall * 0.42);
  ctx.fillStyle = lamp;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
  // cut like an emerald on both sides of the gold: a table in the middle, its slopes catch the light
  const heart = Math.max(7, z.jackpotHalf * travel * 2) / 2 + 1.6;
  for (const side of [-1, 1]) {
    const a = mid + side * heart;
    const b = side < 0 ? x : x + w;
    const c = Math.min(Math.abs(b - a) * 0.3, 7);
    if (c < 2) continue;
    const ia = a + side * c;
    const ib = b - side * c;
    const top = y + 1;
    const foot = y + tall - 1;
    const it = top + 7.5;
    const f = foot - 7.5;
    for (const [fill, pts] of [
      ['rgba(240,255,170,0.62)', [a, top, b, top, ib, it, ia, it]],
      ['rgba(0,84,26,0.42)', [a, foot, b, foot, ib, f, ia, f]],
      [side < 0 ? 'rgba(226,255,190,0.4)' : 'rgba(0,74,30,0.34)', [b, top, b, foot, ib, f, ib, it]],
      [side < 0 ? 'rgba(0,74,30,0.26)' : 'rgba(226,255,190,0.34)', [a, top, a, foot, ia, f, ia, it]],
      ['rgba(255,255,255,0.2)', [ia, it, ia + (ib - ia) * 0.62, it, ia + (ib - ia) * 0.2, f, ia, f]],
    ] as ReadonlyArray<readonly [string, readonly number[]]>) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i]!, pts[i + 1]!);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(244,255,210,0.75)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(Math.min(ia, ib), it, Math.abs(ib - ia), f - it);
  }
  // cut edges: light on the left, dark on the right
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.fillRect(x, y, 1.6, tall);
  ctx.fillStyle = 'rgba(0,70,14,0.45)';
  ctx.fillRect(x + w - 1.6, y, 1.6, tall);
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  capsule(ctx, x + 3, y + 3, Math.max(0, w - 6), 2.4);
  ctx.fill();

  // JACKPOT: the sweet spot, a narrow bar of gold at the heart of the green
  const jw = Math.max(7, z.jackpotHalf * travel * 2);
  ctx.fillStyle = '#4A2600';
  ctx.fillRect(mid - jw / 2 - 1.6, y + 1, jw + 3.2, tall - 2);
  ctx.fillStyle = blend(ctx.createLinearGradient(mid - jw / 2, 0, mid + jw / 2, 0), [
    [0, '#FF9E0A'], [0.24, '#FFD23C'], [0.5, '#FFFCDC'], [0.76, '#FFD23C'], [1, '#F08A00'],
  ]);
  ctx.fillRect(mid - jw / 2, y + 1, jw, tall - 2);
  // a gold pip in the mount below it, so the heart is marked even with the pointer over it
  for (const side of [-1, 1]) {
    const py = side < 0 ? y - 2.4 : y + tall + 2.4;
    ctx.beginPath();
    ctx.moveTo(mid - 6, py);
    ctx.lineTo(mid + 6, py);
    ctx.lineTo(mid, py - side * 7);
    ctx.closePath();
    ctx.fillStyle = '#FFF3A8';
    ctx.fill();
    ctx.strokeStyle = '#4A2600';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
}

/** The light round the window while a tap would be Perfect. */
export function paintHalo(ctx: Ctx, w: number, h: number): void {
  const x = HALO_PAD;
  const tall = h + PROUD * 2;
  for (const [grow, lw, a] of [[10, 9, 0.12], [7.5, 6, 0.22], [5.6, 4, 0.5], [4.8, 2.4, 1]] as const) {
    ctx.strokeStyle = a === 1 ? '#F2FFB0' : `rgba(190,255,70,${a})`;
    ctx.lineWidth = lw;
    capsule(ctx, x - grow, x - grow, w + grow * 2, tall + grow * 2, 5 + grow);
    ctx.stroke();
  }
}

// ------------------------------------------------------------------ marks and tags

export const ARROW_W = 17;
export const ARROW_H = 16;
/** Two fat cream chevrons pointing right: this green will not keep still. */
export function paintArrow(ctx: Ctx): void {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const [color, lw] of [['#3A1602', 6], ['#FFFBE6', 2.9]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    for (const x of [3.6, 9.2]) {
      ctx.beginPath();
      ctx.moveTo(x, 3.6);
      ctx.lineTo(x + 4, ARROW_H / 2);
      ctx.lineTo(x, ARROW_H - 3.6);
      ctx.stroke();
    }
  }
}

export const TAG_H = 24;
export const TAG_W = 64;
/** What the harder pattern pays, on a red enamel plate in brass. */
export function paintTag(ctx: Ctx, pay: number): void {
  const w = TAG_W;
  const h = TAG_H;
  capsule(ctx, 0.5, 0.5, w - 1, h - 1, 9);
  ctx.fillStyle = '#2A1203';
  ctx.fill();
  capsule(ctx, 1.6, 1.6, w - 3.2, h - 3.2, 8);
  ctx.fillStyle = brass(ctx, 0, h);
  ctx.fill();
  capsule(ctx, 3.6, 3.6, w - 7.2, h - 7.2, 6);
  ctx.fillStyle = down(ctx, 3, h - 3, [[0, '#8E1626'], [0.5, '#5E0A1C'], [1, '#3C0414']]);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  capsule(ctx, 6, 4.4, w - 12, 4.2, 2.1);
  ctx.fill();
  ctx.drawImage(coinSprite(), 5, 4, 16, 16);
  ctx.font = displayFont(15);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#2A0410';
  ctx.lineWidth = 3;
  ctx.strokeText(`x${pay}`, 39.5, h / 2 + 0.6);
  ctx.fillStyle = '#FFEFA0';
  ctx.fillText(`x${pay}`, 39.5, h / 2 + 0.6);
}

// ------------------------------------------------------------------ pointer and light

export const NEEDLE_W = 28;
/** How far the needle stands above and below the meter. */
export const NEEDLE_TOP = 19;
export const NEEDLE_FOOT = 10;

/**
 * A big ruby in a gold claw on a cream blade. Its colour and lopsided shape appear nowhere else on
 * the bar, so the eye never loses the moving part.
 */
export function paintNeedle(ctx: Ctx, h: number): void {
  const H = h + NEEDLE_TOP + NEEDLE_FOOT;
  const c = NEEDLE_W / 2;
  ctx.lineJoin = 'round';
  const poly = (pts: ReadonlyArray<readonly [number, number]>): void => {
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i ? ctx.lineTo(c + px, py) : ctx.moveTo(c + px, py)));
    ctx.closePath();
  };
  // the blade's own shadow on the glass
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  capsule(ctx, c - 2.6, 16, 8.4, H - 18);
  ctx.fill();
  const foot = H - 6;
  poly([[-4.6, 12], [4.6, 12], [3.4, foot], [-3.4, foot]]);
  ctx.fillStyle = '#2A0904';
  ctx.fill();
  poly([[-3, 12], [0, 12], [0, foot], [-2, foot]]);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  poly([[0, 12], [3, 12], [2, foot], [0, foot]]);
  ctx.fillStyle = '#F1DDB4';
  ctx.fill();
  // a gold bead at its foot
  for (const [r, fill] of [[4.9, '#2A0904'], [3.6, '#F5B73A'], [1.9, '#FFF0AE']] as const) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(c - (r < 2 ? 0.7 : 0), foot - (r < 2 ? 0.8 : 0), r, 0, TAU);
    ctx.fill();
  }
  // the ruby
  const tip = NEEDLE_TOP + 7;
  const shape: ReadonlyArray<readonly [number, number]> = [[-7, 2.8], [7, 2.8], [11, 8.6], [0, tip], [-11, 8.6]];
  poly(shape);
  ctx.strokeStyle = '#2A0904';
  ctx.lineWidth = 5.2;
  ctx.stroke();
  ctx.strokeStyle = '#FFD25A';
  ctx.lineWidth = 2.8;
  ctx.stroke();
  poly(shape);
  ctx.fillStyle = '#E8202E';
  ctx.fill();
  const facets: ReadonlyArray<readonly [ReadonlyArray<readonly [number, number]>, string]> = [
    [[[-7, 2.8], [-4.4, 8.6], [-11, 8.6]], '#FF8F7E'],
    [[[-7, 2.8], [7, 2.8], [4.4, 8.6], [-4.4, 8.6]], '#FFC4B2'],
    [[[7, 2.8], [11, 8.6], [4.4, 8.6]], '#F2434A'],
    [[[-11, 8.6], [-4.4, 8.6], [0, tip]], '#FF5046'],
    [[[-4.4, 8.6], [4.4, 8.6], [0, tip]], '#EA1E30'],
    [[[4.4, 8.6], [11, 8.6], [0, tip]], '#9C0A20'],
  ];
  for (const [pts, fill] of facets) {
    poly(pts);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.fillStyle = '#FFFFFF';
  capsule(ctx, c - 5, 3.7, 6.4, 2);
  ctx.fill();
}

export const TRAIL_W = 64;
export const TRAIL_H = 32;
/** A comet tail: solid and full height at the left, thinning to nothing at the right. */
export function paintTrail(ctx: Ctx): void {
  const mid = TRAIL_H / 2;
  ctx.fillStyle = blend(ctx.createLinearGradient(0, 0, TRAIL_W, 0), [
    [0, 'rgba(255,255,255,1)'], [0.12, 'rgba(255,240,190,0.95)'], [0.4, 'rgba(255,150,70,0.62)'], [0.72, 'rgba(255,60,90,0.3)'], [1, 'rgba(210,40,160,0)'],
  ]);
  // nested wedges give a soft edge without a blur
  for (const [half, a] of [[15, 0.42], [10, 0.6], [4.5, 0.95]] as const) {
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.moveTo(0, mid - half);
    ctx.quadraticCurveTo(26, mid - half * 0.86, TRAIL_W, mid - 1);
    ctx.lineTo(TRAIL_W, mid + 1);
    ctx.quadraticCurveTo(26, mid + half * 0.86, 0, mid + half);
    ctx.closePath();
    ctx.fill();
  }
}

export const PULSE_W = 80;
export const PULSE_H = 48;
/** Light on its way along the meter, moving right: hot at the front and brightest on the rails. */
export function paintPulse(ctx: Ctx, color: string): void {
  const n = Number.parseInt(color.slice(1), 16);
  const rgb = `${n >> 16},${(n >> 8) & 255},${n & 255}`;
  const run = (a: number): CanvasGradient => blend(ctx.createLinearGradient(0, 0, PULSE_W, 0), [
    [0, `rgba(${rgb},0)`], [0.6, `rgba(${rgb},${a * 0.55})`], [0.86, `rgba(${rgb},${a})`], [0.94, `rgba(255,255,255,${a})`], [1, 'rgba(255,255,255,0)'],
  ]);
  const body = run(0.5);
  const rail = run(0.95);
  // row by row, each set back a little more towards the rails, so the front bulges like a wave
  for (let y = 0; y < PULSE_H; y++) {
    const v = (y + 0.5) / PULSE_H * 2 - 1;
    const back = 9 * v * v;
    ctx.setTransform(1, 0, 0, 1, -back, 0);
    ctx.fillStyle = Math.abs(v) > 0.68 ? rail : body;
    ctx.fillRect(back, y, PULSE_W, 1);
  }
}

export const STAR = 32;
/** A four-point star of light. */
export function paintStar(ctx: Ctx): void {
  const m = STAR / 2;
  ctx.fillStyle = blend(ctx.createRadialGradient(m, m, 0, m, m, m * 0.62), [[0, 'rgba(255,255,255,0.8)'], [1, 'rgba(255,248,200,0)']]);
  ctx.fillRect(0, 0, STAR, STAR);
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(m, 0);
  ctx.quadraticCurveTo(m, m, STAR, m);
  ctx.quadraticCurveTo(m, m, m, STAR);
  ctx.quadraticCurveTo(m, m, 0, m);
  ctx.quadraticCurveTo(m, m, m, 0);
  ctx.fill();
}

// ---------------------------------------------------------------- what the right end cap carries

/** Steps of the hammer's perk shown in the cap. */
export const CAP_PIPS = 5;

/** How many of the cap's steps a perk of `pips` out of `max` lights: a first pip shows, and only a full one fills it. */
export const capLit = (pips: number, max: number): number =>
  pips >= max ? CAP_PIPS : Math.min(CAP_PIPS - 1, Math.ceil((pips / Math.max(1, max)) * CAP_PIPS));

/** Step `i` of the arc round the right cap of the meter `rect`, from its top to its foot. */
export function capPip(rect: { x: number; y: number; w: number; h: number }, i: number): { x: number; y: number; size: number } {
  const a = ((i / (CAP_PIPS - 1)) * 2 - 1) * 1.12;
  const tall = rect.h / 2 + bezelOf(rect.h);
  return { x: rect.x + rect.w + EDGE - 5 + Math.cos(a) * 15, y: rect.y + rect.h / 2 + Math.sin(a) * tall * 0.98, size: 12 };
}

/** The stars that count a streak: one row of pictures, first the empty socket, then lit in the colour of each step. */
export const STUD = 22;
export const STUD_COLORS = [
  ['#FFF6B8', '#FFC52E', '#C46A00'], ['#FFE2A8', '#FF8A1E', '#B83200'], ['#FFC9B0', '#FF4A32', '#9C0A1E'],
  ['#FFC4F2', '#F03CB4', '#8A0A74'], ['#E0CCFF', '#9A5CFF', '#43139C'], ['#E8FFFF', '#4CD8FF', '#0A5CA8'],
] as const;

export function paintStuds(ctx: Ctx): void {
  const star = (cx: number, r: number, round: number): void => {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const q = i % 2 ? r * round : r;
      ctx.lineTo(cx + Math.cos(a) * q, STUD / 2 + 0.5 + Math.sin(a) * q);
    }
    ctx.closePath();
  };
  ctx.lineJoin = 'round';
  for (let i = 0; i <= STUD_COLORS.length; i++) {
    const cx = STUD * (i + 0.5);
    star(cx, 7.4, 0.52);
    ctx.strokeStyle = '#2A1203';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = down(ctx, 2, STUD - 2, [[0, '#FFF0B0'], [0.5, '#E0A02A'], [1, '#7A4406']]);
    ctx.lineWidth = 2.6;
    ctx.stroke();
    if (!i) {
      ctx.fillStyle = down(ctx, 3, STUD - 3, [[0, '#1C0B02'], [1, '#5A3410']]);
      ctx.fill();
      continue;
    }
    const [light, main, deep] = STUD_COLORS[i - 1]!;
    ctx.fillStyle = down(ctx, 3, STUD - 3, [[0, light], [0.45, main], [1, deep]]);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.ellipse(cx - 1.4, STUD / 2 - 2.4, 1.9, 1.2, -0.5, 0, TAU);
    ctx.fill();
  }
}
