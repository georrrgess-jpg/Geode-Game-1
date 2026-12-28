/**
 * Hammer drawing: the posed in-game hammer and the portrait used by the shop and reveal
 * cards. The art is one rendered sprite per hammer (art/hammers.py), sliced into head,
 * shaft and grip so the head can squash on impact and portraits can use a shorter haft.
 */
import { boundsOf } from './blit';
import type { HammerVisual } from '../shared/types';
import { glow, hash, inkStroke, poly, roundRect, sparkle, TAU, type Ctx } from './fxMath';
import { drawForged, forgedStep, HAMMER_DESIGNS, type HammerDesign } from './hammerDesigns';
import { drawElementFront, drawForceBands } from './hammerElement';
import { setTrailVisual } from './hammerSwing';
import { sprite } from './sprites';

export const isHammer = (visual: string): visual is HammerVisual => visual in HAMMER_DESIGNS;
export const hammerDesign = (visual: HammerVisual): HammerDesign => HAMMER_DESIGNS[visual] ?? HAMMER_DESIGNS.wood;

// Design space: grip at (0,0), y down. UNIT_LENGTH units map to stage.hammer.length.
const HEAD_Y = -80;
const UNIT_LENGTH = 100;
/** The sprite covers x -80..80, y -134..26. */
const LEFT = -80;
const TOP = -134;
const SPAN = 160;
/** Head slice, relative to the head centre. */
const HEAD_TOP = TOP - HEAD_Y;
const HEAD_BOTTOM = 28;
/** Everything below this is the grip and pommel. */
const GRIP_TOP = -36;

export interface HammerPose {
  x: number; // grip position, CSS px
  y: number;
  angle: number; // 0 = upright, negative tilts the head left
  length: number;
  /** Head squash along the strike axis: > 1 stretched, < 1 squashed. */
  squash: number;
  /** 0..1 streak charge (streak >= 5): a halo and crawling arcs. */
  electric: number;
  alpha?: number;
  /** 0..1 white heat on the head. */
  flash?: number;
  /** An after-image: just the metal, no lights or charge. */
  ghost?: boolean;
  /** Length along the haft, stretched by speed (1 = true size). */
  stretch?: number;
  /** 0..1 star on the head at the top of the wind-up. */
  gleam?: number;
}

/** Copy the sprite rows covering design y0..y1 into the box (x, dy, SPAN, dh). */
function slice(
  ctx: Ctx, img: CanvasImageSource & { width: number }, y0: number, y1: number, dy: number, dh: number,
  shape: CanvasImageSource = img,
): void {
  const q = img.width / SPAN;
  // only the columns the art reaches: the empty sides cost as much to turn as the metal does
  // (`shape` is the picture the art came from, where `img` is repainted each frame)
  const b = typeof HTMLImageElement !== 'undefined' && shape instanceof HTMLImageElement ? boundsOf(shape) : { x0: 0, x1: 1 };
  const sx = Math.floor(b.x0 * img.width);
  const sw = Math.ceil(b.x1 * img.width) - sx;
  ctx.drawImage(img, sx, (y0 - TOP) * q, sw, (y1 - y0) * q, LEFT + sx / q, dy, sw / q, dh);
}

const headSlice = (ctx: Ctx, img: CanvasImageSource & { width: number }, dx = 0, dy = 0, shape: CanvasImageSource = img): void => {
  ctx.translate(dx, dy);
  slice(ctx, img, TOP, HEAD_Y + HEAD_BOTTOM, HEAD_TOP, HEAD_BOTTOM - HEAD_TOP, shape);
  ctx.translate(-dx, -dy);
};

// ---------- tinted silhouettes and shine ----------
const tints = new Map<string, HTMLCanvasElement>();

/** The sprite's silhouette filled with one colour. */
function tinted(visual: HammerVisual, img: HTMLImageElement, color: string): HTMLCanvasElement | null {
  const key = `${visual}:${color}`;
  let c = tints.get(key);
  if (!c) {
    if (typeof document === 'undefined') return null;
    c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const g = c.getContext('2d');
    if (!g) return null;
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, c.width, c.height);
    tints.set(key, c);
  }
  return c;
}

/** The white of the blow, made while nobody strikes: the mine may be entered before the bench has played a break ahead. */
export function warmHammer(visual: HammerVisual): void {
  const img = sprite(`hammer/${visual}`);
  if (img) tinted(visual, img, '#FFFFFF');
}

let shineCanvas: HTMLCanvasElement | null = null;
const SHINE_PX = 224;

/** A diagonal shine that crosses the head every `period` seconds, masked by the sprite. */
function shine(ctx: Ctx, img: HTMLImageElement, t: number, period: number, alpha: number): void {
  const p = (((t % period) + period) % period) / period;
  if (p > 0.3 || typeof document === 'undefined') return;
  if (!shineCanvas) {
    shineCanvas = document.createElement('canvas');
    shineCanvas.width = shineCanvas.height = SHINE_PX;
  }
  const g = shineCanvas.getContext('2d');
  if (!g) return;
  const k = SHINE_PX / SPAN;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, SHINE_PX, SHINE_PX);
  g.drawImage(img, 0, 0, SHINE_PX, SHINE_PX);
  g.globalCompositeOperation = 'source-in';
  g.setTransform(k, 0, 0, k, -LEFT * k, -TOP * k);
  const x = -90 + (p / 0.3) * 180;
  const grad = g.createLinearGradient(x - 16, HEAD_Y - 8, x + 16, HEAD_Y + 8);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(LEFT, TOP, SPAN, SPAN);
  headSlice(ctx, shineCanvas, 0, 0, img);
}

// ---------- electric charge ----------
/**
 * The streak charge, painted once per hammer: a soft halo that sits behind the head and a
 * few frames of fine arcs that crawl round its edge. The art itself is never tinted, and a
 * frame costs two blits.
 */
interface Charge {
  halo: HTMLCanvasElement;
  arcs: HTMLCanvasElement[];
  /** Box both layers cover, in head-local design units. */
  x: number;
  y: number;
  w: number;
  h: number;
}

const charges = new Map<HammerVisual, Charge>();
const HALO_Q = 1;
const ARC_Q = 2.5;
const ARC_FRAMES = 4;
const MARGIN = 18;
const RAYS = 48;

type Pt = [number, number];

/** The head's bounding box and edge points, read once from the sprite's alpha. */
function outline(img: HTMLImageElement): { box: [number, number, number, number]; edge: Pt[] } | null {
  const w = SPAN;
  const h = HEAD_BOTTOM - HEAD_TOP;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.translate(-LEFT, -HEAD_TOP);
  headSlice(g, img);
  let a: Uint8ClampedArray;
  try {
    a = g.getImageData(0, 0, w, h).data;
  } catch {
    return null;
  }
  const solid = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && a[((y | 0) * w + (x | 0)) * 4 + 3]! > 140;
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!solid(x, y)) continue;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x + 1);
      y1 = Math.max(y1, y + 1);
    }
  }
  if (x1 <= x0) return null;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const edge: Pt[] = [];
  for (let i = 0; i < RAYS; i++) {
    const dx = Math.cos((i * TAU) / RAYS);
    const dy = Math.sin((i * TAU) / RAYS);
    let far = 4;
    for (let r = 4; r < w; r++) if (solid(cx + dx * r, cy + dy * r)) far = r;
    edge.push([cx + dx * far + LEFT, cy + dy * far + HEAD_TOP]);
  }
  return { box: [x0 + LEFT, y0 + HEAD_TOP, x1 + LEFT, y1 + HEAD_TOP], edge };
}

function layer(w: number, h: number): [HTMLCanvasElement, Ctx] | null {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  const g = c.getContext('2d');
  return g ? [c, g] : null;
}

/** One forked thread of lightning hugging the edge from point `from` over `span` points. */
function arc(g: Ctx, edge: Pt[], from: number, span: number, seed: number): void {
  const mid: Pt = edge.reduce<Pt>((m, p) => [m[0] + p[0] / RAYS, m[1] + p[1] / RAYS], [0, 0]);
  const out = (p: Pt, d: number): Pt => {
    const len = Math.hypot(p[0] - mid[0], p[1] - mid[1]) || 1;
    return [p[0] + ((p[0] - mid[0]) / len) * d, p[1] + ((p[1] - mid[1]) / len) * d];
  };
  const pts: Pt[] = [];
  const steps = span * 2;
  for (let i = 0; i <= steps; i++) {
    const u = i / 2;
    const a = edge[(from + Math.floor(u)) % RAYS]!;
    const b = edge[(from + Math.ceil(u)) % RAYS]!;
    const t = u - Math.floor(u);
    const lift = 1.5 + Math.sin((i / steps) * Math.PI) * 3 + (hash(seed + i * 3.1) - 0.5) * 6;
    pts.push(out([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], lift));
  }
  const fork = pts[Math.floor(steps * 0.55)]!;
  const tip = out(fork, 4 + hash(seed + 5) * 4);
  const trace = (): void => {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.moveTo(fork[0], fork[1]);
    g.lineTo((fork[0] + tip[0]) / 2 + (hash(seed + 9) - 0.5) * 6, (fork[1] + tip[1]) / 2 + (hash(seed + 11) - 0.5) * 6);
    g.lineTo(tip[0], tip[1]);
  };
  for (const [color, width, alpha] of [['#2FA8FF', 6, 0.22], ['#59D6FF', 3, 0.55], ['#C8F6FF', 1.6, 0.95], ['#FFFFFF', 0.7, 1]] as const) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.globalAlpha = alpha;
    trace();
    g.stroke();
  }
  g.globalAlpha = 1;
  for (const p of [pts[0]!, pts[pts.length - 1]!]) sparkle(g, p[0], p[1], 3.4, '#E9FCFF');
}

function chargeOf(visual: HammerVisual, img: HTMLImageElement): Charge | null {
  const have = charges.get(visual);
  if (have || typeof document === 'undefined') return have ?? null;
  const shape = outline(img);
  if (!shape) return null;
  const [x0, y0, x1, y1] = shape.box;
  const x = x0 - MARGIN;
  const y = y0 - MARGIN;
  const w = x1 - x0 + MARGIN * 2;
  const h = y1 - y0 + MARGIN * 2;

  const halo = layer(w * HALO_Q, h * HALO_Q);
  if (!halo) return null;
  const [haloCanvas, g] = halo;
  g.setTransform(HALO_Q, 0, 0, HALO_Q, -x * HALO_Q, -y * HALO_Q);
  // rings of faint silhouettes add up to a soft falloff; a tight bright lip finishes it
  for (const [color, r, alpha] of [
    ['#FF8A14', 11, 0.035], ['#FFA51E', 8.5, 0.05], ['#FFC22E', 6, 0.075], ['#FFD84A', 4, 0.11], ['#FFF6C8', 1.7, 0.5],
  ] as const) {
    const sil = tinted(visual, img, color);
    if (!sil) return null;
    g.globalAlpha = alpha;
    for (let i = 0; i < 16; i++) headSlice(g, sil, Math.cos((i * TAU) / 16) * r, Math.sin((i * TAU) / 16) * r);
  }
  tints.clear();

  const arcs: HTMLCanvasElement[] = [];
  for (let f = 0; f < ARC_FRAMES; f++) {
    const frame = layer(w * ARC_Q, h * ARC_Q);
    if (!frame) return null;
    const [c, a] = frame;
    a.setTransform(ARC_Q, 0, 0, ARC_Q, -x * ARC_Q, -y * ARC_Q);
    a.lineCap = 'round';
    a.lineJoin = 'round';
    for (let i = 0; i < 3; i++) {
      const seed = f * 37 + i * 11 + 3;
      // spread round the head, never the stretch where the handle joins
      const from = Math.floor(i * (RAYS / 3) + f * 5 + hash(seed) * 6) % RAYS;
      arc(a, shape.edge, from, 5 + Math.floor(hash(seed + 1) * 4), seed);
    }
    arcs.push(c);
  }
  const charge = { halo: haloCanvas, arcs, x, y, w, h };
  charges.set(visual, charge);
  return charge;
}

function chargeLayer(ctx: Ctx, c: Charge, img: HTMLCanvasElement, alpha: number): void {
  const base = ctx.globalAlpha;
  const quality = ctx.imageSmoothingQuality;
  ctx.globalAlpha = base * alpha;
  ctx.imageSmoothingQuality = 'low'; // soft light needs no costly resampling
  ctx.drawImage(img, c.x, c.y, c.w, c.h);
  ctx.imageSmoothingQuality = quality;
  ctx.globalAlpha = base;
}

/** Shown for the few milliseconds before the sprite has decoded. */
function placeholder(ctx: Ctx, d: HammerDesign, headY: number): void {
  ctx.beginPath();
  roundRect(ctx, -5.5, headY, 11, 16 - headY, 5);
  ctx.fillStyle = '#8A5A34';
  ctx.fill();
  inkStroke(ctx, 2.6);
  ctx.beginPath();
  roundRect(ctx, -d.face, headY - 22, d.face + 36, 44, 11);
  ctx.fillStyle = d.accent;
  ctx.fill();
  inkStroke(ctx, 2.6);
}

/** `inHand`: the one the player swings, which also wears its bands of force and its charm. */
function paintHammer(ctx: Ctx, visual: HammerVisual, pose: HammerPose, time: number, headY: number, inHand = false): void {
  const d = hammerDesign(visual);
  const s = pose.length / UNIT_LENGTH;
  if (!(s > 0)) return;
  const img = sprite(`hammer/${visual}`);
  const sq = pose.squash;
  ctx.save();
  ctx.globalAlpha *= pose.alpha ?? 1;
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.angle);
  const long = pose.stretch ?? 1;
  ctx.scale(s / Math.sqrt(long), s * long);
  ctx.imageSmoothingQuality = 'high';

  if (d.aura && !pose.ghost) glow(ctx, 0, headY, 60 + Math.sin(time * 2.6) * 3, d.aura, 0.42);

  const k = pose.electric > 0.01 && !pose.ghost ? pose.electric : 0;
  const charge = k && img ? chargeOf(visual, img) : null;
  const stretch = 1 / Math.sqrt(sq);
  // the halo goes behind the whole hammer, so the art stays clean on top of it
  if (charge) {
    ctx.translate(0, headY);
    ctx.scale(sq, stretch);
    chargeLayer(ctx, charge, charge.halo, k * (0.86 + 0.14 * Math.sin(time * 9)));
    ctx.scale(1 / sq, 1 / stretch);
    ctx.translate(0, -headY);
  }

  if (img) {
    // shaft from under the (possibly squashed) head down to the grip
    const bottom = headY + HEAD_BOTTOM * stretch;
    if (bottom < GRIP_TOP) slice(ctx, img, HEAD_Y + HEAD_BOTTOM, GRIP_TOP, bottom - 1, GRIP_TOP - bottom + 1.5);
    slice(ctx, img, GRIP_TOP, TOP + SPAN, GRIP_TOP, TOP + SPAN - GRIP_TOP);
    if (inHand) {
      drawForceBands(ctx, pose, time);
      // over the bands of force, or a high Power would hide the forged collar
      ctx.translate(0, HEAD_Y);
      drawForged(ctx, visual, forgedStep(), 'haft');
      ctx.translate(0, -HEAD_Y);
    }
  }

  ctx.translate(0, headY);
  ctx.scale(sq, stretch);
  if (!pose.ghost) d.under?.(ctx, time);
  if (img) {
    headSlice(ctx, img);
    if (inHand) drawForged(ctx, visual, forgedStep(), 'head');
    if (d.grade > 0 && !pose.ghost) shine(ctx, img, time, d.grade === 2 ? 2.6 : 3.4, 0.75);
    const white = (pose.flash ?? 0) > 0.02 ? tinted(visual, img, '#FFFFFF') : null;
    if (white) {
      const base = ctx.globalAlpha;
      ctx.globalAlpha = base * Math.min(1, pose.flash!) * 0.85;
      headSlice(ctx, white);
      ctx.globalAlpha = base;
    }
  } else {
    ctx.translate(0, -headY);
    placeholder(ctx, d, headY);
    ctx.translate(0, headY);
  }
  if (!pose.ghost) d.live?.(ctx, time);
  if (!pose.ghost && (pose.flash ?? 0) > 0.02) d.strike?.(ctx, Math.min(1, pose.flash!));
  if (charge) {
    // a crackle: the arcs jump to a new shape, and dim between some jumps
    const step = Math.floor(time * 11);
    chargeLayer(ctx, charge, charge.arcs[step % ARC_FRAMES]!, k * (hash(step) > 0.22 ? 1 : 0.4));
  }
  if (inHand) {
    ctx.scale(1 / sq, 1 / stretch);
    ctx.translate(0, -headY);
    drawElementFront(ctx, visual, pose, time, false);
  }
  ctx.restore();
}

/** Draw a hammer with its grip at pose.x/y (the in-game hammer). */
export function drawHammer(ctx: Ctx, visual: HammerVisual, pose: HammerPose, time: number): void {
  setTrailVisual(visual);
  paintHammer(ctx, visual, pose, time, HEAD_Y, true);
  drawHammerFire(ctx, pose, time);
}

// ---------------------------------------------------------------- the streak's fire

/** Outer, middle and core of the flame at each step of the ladder; the first step only glows. */
const FIRE = [
  ['#FF5A0A', '#FFA21F', '#FFF0A0'], // 10: orange
  ['#FF5A0A', '#FFB52E', '#FFF6C0'], // 15: orange, more of it
  ['#1560FF', '#45B8FF', '#E6FBFF'], // 20: blue
  ['#9FC8FF', '#EAF6FF', '#FFFFFF'], // 30: white
  ['#FFB01F', '#FFF0B0', '#FFFFFF'], // 50: white gold, under a crown of sparks
] as const;
const FLAME_W = 40;
const FLAME_H = 72;
const flames: HTMLCanvasElement[] = [];
let fire = 0;

/** The step of the ladder the hammer in the player's hand burns at. */
export function setHammerFire(step: number): void {
  fire = step;
}

/** Paints the flames, two shapes to a colour. True: nothing more to do. */
export function bakeFlames(): boolean {
  if (flames.length) return true;
  for (const [outer, mid, core] of FIRE) {
    for (const lean of [-1, 1]) {
      const made = layer(FLAME_W * 2, FLAME_H * 2);
      if (!made) return true;
      const [c, g] = made;
      g.scale(2, 2);
      g.translate(FLAME_W / 2, FLAME_H - 6);
      const lick = (w: number, h: number, color: string, alpha: number): void => {
        g.beginPath();
        g.moveTo(-w * 0.55, 0);
        g.bezierCurveTo(-w * 1.15, -h * 0.4, -w * 0.15 + lean * 2, -h * 0.5, lean * w * 0.45, -h);
        g.bezierCurveTo(lean * w * 0.35 + w * 0.3, -h * 0.62, w * 1.15, -h * 0.34, w * 0.55, 0);
        g.quadraticCurveTo(0, h * 0.09, -w * 0.55, 0);
        const fade = g.createLinearGradient(0, 4, 0, -h);
        fade.addColorStop(0, color);
        fade.addColorStop(0.6, color);
        fade.addColorStop(1, `${color}30`);
        g.globalAlpha = alpha;
        g.fillStyle = fade;
        g.fill();
      };
      lick(17, 63, outer, 0.35);
      lick(14, 56, outer, 0.85);
      lick(9.5, 40, mid, 0.95);
      lick(5, 22, core, 1);
      flames.push(c);
    }
  }
  return true;
}

/** Flames stand upright however the hammer is held. At most eight pictures. */
export function drawHammerFire(ctx: Ctx, pose: HammerPose, time: number): void {
  if (fire < 2 || pose.ghost || pose.electric <= 0.01 || !flames.length) return;
  const at = Math.min(fire, 6) - 2;
  const crown = fire >= 6;
  const n = crown ? 5 : Math.min(6, 3 + at);
  const L = pose.length;
  const sin = Math.sin(pose.angle);
  const cos = Math.cos(pose.angle);
  const hx = pose.x + sin * L * 0.86;
  const hy = pose.y - cos * L * 0.86;
  ctx.save();
  ctx.globalAlpha *= pose.electric * (pose.alpha ?? 1);
  for (let i = 0; i < n; i++) {
    const u = n > 1 ? i / (n - 1) - 0.5 : 0;
    const wave = Math.sin(time * 11 + i * 2.4);
    const img = flames[at * 2 + ((i + Math.floor(time * 7)) % 2)]!;
    const h = L * (0.5 - Math.abs(u) * 0.26 + at * 0.02) * (1 + 0.16 * wave);
    const w = (h * FLAME_W) / FLAME_H * 1.15;
    // rooted in the metal: a flame starts below the top edge and hides its own foot
    const x = hx + cos * u * L * 0.56;
    const y = hy + sin * u * L * 0.56 + L * 0.03;
    ctx.drawImage(img, x - w / 2, y - h, w, h);
  }
  if (crown) {
    for (let i = 0; i < 3; i++) {
      const a = time * 2.2 + (i * TAU) / 3;
      sparkle(ctx, hx + Math.cos(a) * L * 0.36, hy - L * 0.42 + Math.sin(a) * L * 0.09, L * (0.055 + 0.03 * Math.sin(time * 9 + i * 2)), '#FFFBD8');
    }
  }
  ctx.restore();
}

/** Portraits use a shorter haft so the head is the hero. */
const PORTRAIT_HEAD_Y = -64;
const PORTRAIT_TILT = -0.62;

function backdrop(ctx: Ctx, d: HammerDesign, size: number, time: number): void {
  const r = size * 0.5;
  if (d.grade === 0) {
    glow(ctx, 0, 0, r, d.accent, 0.3);
    return;
  }
  glow(ctx, 0, 0, r, d.accent, d.grade === 2 ? 0.65 : 0.48);
  if (d.grade === 2) {
    const base = ctx.globalAlpha;
    ctx.save();
    ctx.rotate(time * 0.25);
    ctx.globalAlpha = base * 0.2;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = (i * TAU) / 9;
      poly(ctx, [0, 0, Math.cos(a - 0.1) * r, Math.sin(a - 0.1) * r, Math.cos(a + 0.1) * r, Math.sin(a + 0.1) * r]);
    }
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.82, 0, TAU);
    ctx.globalAlpha = base * 0.35;
    inkStroke(ctx, Math.max(0.8, size * 0.008), d.accent);
    ctx.globalAlpha = base;
  }
}

/** Portrait of a hammer centred at (x, y) inside a size x size box. */
export function drawHammerPreview(
  ctx: CanvasRenderingContext2D, visual: HammerVisual, x: number, y: number, size: number, time: number,
): void {
  if (!(size > 0)) return;
  const d = hammerDesign(visual);
  const s = size / 137;
  const angle = PORTRAIT_TILT + Math.sin(time * 1.6) * 0.045;
  const bob = Math.sin(time * 2.1) * size * 0.012;
  ctx.save();
  ctx.translate(x, y);
  backdrop(ctx, d, size, time);
  paintHammer(
    ctx, visual,
    { x: 37 * s, y: 46 * s + bob, angle, length: UNIT_LENGTH * s, squash: 1, electric: 0 },
    time, PORTRAIT_HEAD_Y,
  );
  if (d.grade === 2) {
    for (let i = 0; i < 3; i++) {
      const p = Math.max(0, Math.sin(time * 1.9 + i * 2.2) - 0.5) / 0.5;
      sparkle(ctx, [-0.36, 0.34, 0.26][i]! * size, [0.2, -0.3, 0.3][i]! * size, p * size * 0.055, '#FFFFFF');
    }
  }
  ctx.restore();
}
