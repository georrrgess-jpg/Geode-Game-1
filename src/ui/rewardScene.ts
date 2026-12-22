/**
 * The painted stages behind the reward sequences: the geode chest (it drops, knocks, swings its
 * lid and throws its hoard), the daily present (the lid flies off) and the level honour (a trophy
 * under falling gold). One full-screen canvas each, made of a few large pictures cut once.
 */
import { glowSprite, puffSprite, shaftSprite } from '../render/fxSprites';
import { sprite } from '../render/sprites';
import { clamp01, easeOut, easeOutBack, sparkle } from './art';

type Ctx = CanvasRenderingContext2D;

/** Where the thing on show stands, in the canvas's own pixels. */
export interface Zone {
  x: number;
  y: number;
  w: number;
  h: number;
}

const TAU = Math.PI * 2;
const hash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const cut = new Map<string, HTMLCanvasElement>();

function baked(key: string, w: number, h: number, paint: (c: Ctx) => void): HTMLCanvasElement {
  let s = cut.get(key);
  if (!s) {
    s = document.createElement('canvas');
    s.width = w;
    s.height = h;
    paint(s.getContext('2d')!);
    cut.set(key, s);
  }
  return s;
}

/** Night, glows and beams are all soft: painted small and stretched once, they cost a fraction. */
const SOFT = 0.42;
let softCanvas: HTMLCanvasElement | null = null;

function softLayer(w: number, h: number): Ctx {
  softCanvas ??= document.createElement('canvas');
  const cw = Math.ceil(w * SOFT);
  const ch = Math.ceil(h * SOFT);
  if (softCanvas.width !== cw || softCanvas.height !== ch) {
    softCanvas.width = cw;
    softCanvas.height = ch;
  }
  const c = softCanvas.getContext('2d', { alpha: false })!;
  c.setTransform(cw / w, 0, 0, ch / h, 0, 0);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  return c;
}

function lay(ctx: Ctx, w: number, h: number): void {
  ctx.drawImage(softCanvas!, 0, 0, w, h);
}

/** A fan of wedges fading outwards, alternating the colours given. */
function sunburst(key: string, colors: readonly string[], n: number, fill = 0.5): HTMLCanvasElement {
  return baked(`sun-${key}`, 384, 384, (c) => {
    for (let i = 0; i < n; i++) {
      const col = colors[i % colors.length]!;
      const g = c.createRadialGradient(192, 192, 8, 192, 192, 190);
      g.addColorStop(0, `rgba(${col},0.9)`);
      g.addColorStop(0.45, `rgba(${col},0.5)`);
      g.addColorStop(1, `rgba(${col},0)`);
      c.fillStyle = g;
      const a = (i / n) * TAU;
      const half = (Math.PI / n) * fill;
      c.beginPath();
      c.moveTo(192, 192);
      c.arc(192, 192, 190, a - half, a + half);
      c.closePath();
      c.fill();
    }
  });
}

function spin(ctx: Ctx, img: CanvasImageSource, x: number, y: number, size: number, angle: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.restore();
}

function halo(ctx: Ctx, color: string, x: number, y: number, rx: number, ry: number, a: number): void {
  if (a <= 0.01) return;
  const was = ctx.globalAlpha;
  ctx.globalAlpha = was * Math.min(1, a);
  ctx.drawImage(glowSprite(color), x - rx, y - ry, rx * 2, ry * 2);
  ctx.globalAlpha = was;
}

/** A shaft of light standing on (x, y) and leaning by `angle`. */
function shaft(ctx: Ctx, color: string, x: number, y: number, angle: number, long: number, wide: number, a: number): void {
  if (a <= 0.01 || long < 2) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha *= Math.min(1, a);
  ctx.drawImage(shaftSprite(color), -wide / 2, -long, wide, long);
  ctx.restore();
}

/** A round brass-rimmed stand under whatever is on show. */
function dais(ctx: Ctx, x: number, y: number, rx: number, top: string, side: string): void {
  const ry = rx * 0.22;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(x, y + ry * 1.1, rx * 1.12, ry * 1.1, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = side;
  ctx.beginPath();
  ctx.ellipse(x, y + ry * 0.55, rx, ry, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#D9A54E';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = top;
  ctx.beginPath();
  ctx.ellipse(x, y, rx * 0.9, ry * 0.84, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,236,170,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x, y, rx * 0.72, ry * 0.66, 0, 0, TAU);
  ctx.stroke();
}

/** Dust thrown along the floor by a landing `t` seconds ago. */
function dust(ctx: Ctx, x: number, floor: number, size: number, t: number, force: number): void {
  if (t < 0 || t > 0.5) return;
  const k = t / 0.5;
  const puff = puffSprite('#E9D3A6');
  const was = ctx.globalAlpha;
  ctx.globalAlpha = was * (1 - k) * 0.85 * Math.min(1, force);
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 1 : -1;
    const reach = size * (0.3 + (0.18 + hash(i) * 0.2) * easeOut(k) * force);
    const s = size * (0.14 + hash(i + 3) * 0.1) * (0.6 + k) * force;
    ctx.drawImage(puff, x + side * reach - s / 2, floor - s * 0.6 - (i >> 1) * 0.02 * size * k, s, s * 0.75);
  }
  ctx.globalAlpha = was;
}

/** A ring of light racing out across the floor. */
function floorRing(ctx: Ctx, x: number, floor: number, size: number, t: number): void {
  if (t < 0 || t > 0.55) return;
  const k = t / 0.55;
  const r = size * (0.3 + 0.9 * easeOut(k));
  ctx.save();
  ctx.globalAlpha *= 1 - k;
  ctx.beginPath();
  ctx.ellipse(x, floor, r, r * 0.22, 0, 0, TAU);
  ctx.strokeStyle = '#FFC23D';
  ctx.lineWidth = size * 0.06 * (1 - k) + 2;
  ctx.stroke();
  ctx.strokeStyle = '#FFF6D0';
  ctx.lineWidth = size * 0.02 * (1 - k) + 1;
  ctx.stroke();
  ctx.restore();
}

/** The coin and gem cut small once: sixty of them a frame are drawn from these. */
function small(name: string): HTMLCanvasElement | null {
  const img = sprite(name);
  return img ? baked(`small-${name}`, 64, 64, (c) => c.drawImage(img, 0, 0, 64, 64)) : null;
}

/** One thrown coin or gem: up, down, one dying bounce on the floor, then at rest. */
function thrown(
  ctx: Ctx, i: number, t: number, x: number, y: number, floor: number, unit: number, spread: number,
): void {
  if (t <= 0) return;
  const gravity = unit * 4.2;
  const vx = (hash(i * 3.1) - 0.5) * spread;
  const vy = unit * (1.5 + hash(i * 7.7) * 1.5);
  const rest = floor + (hash(i * 5.3) - 0.35) * unit * 0.16;
  const hit = (vy + Math.sqrt(vy * vy + 2 * gravity * Math.max(0, rest - y))) / gravity;
  let px = x + vx * Math.min(t, hit);
  let py = y - vy * t + (gravity / 2) * t * t;
  let moving = t;
  if (t >= hit) {
    const again = vy * 0.22;
    const s = t - hit;
    const air = (2 * again) / gravity;
    px += vx * 0.3 * Math.min(s, air);
    py = s < air ? rest - again * s + (gravity / 2) * s * s : rest;
    moving = hit + Math.min(s, air);
  }
  const gem = i % 4 === 0;
  const img = small(gem ? 'icon/gem' : 'icon/coin');
  const size = unit * (gem ? 0.12 : 0.096) * (0.75 + hash(i * 2.3) * 0.55);
  const flip = t >= hit ? 1 : 0.25 + 0.75 * Math.abs(Math.cos(moving * 11 + i));
  if (img) ctx.drawImage(img, px - (size * flip) / 2, py - size / 2, size * flip, size);
  if (i % 9 === 0) sparkle(ctx, px, py - size * 0.3, size * 0.5 * Math.abs(Math.sin(t * 6 + i)), '#FFFFFF');
}

// ---------- the geode chest ----------

/** Seconds: it falls, lands, knocks three times, holds its lid ajar and then gives. */
export const CHEST_DROP = 0.34;
export const CHEST_KNOCKS = [0.66, 0.96, 1.2] as const;
export const CHEST_AJAR = 1.4;
export const CHEST_OPEN = 2.0;

export interface ChestShot {
  /** Seconds since the sequence began. */
  age: number;
  /** Seconds since the lid went, or -1. */
  since: number;
  calm: boolean;
}

// where the footing sits inside the chest sprites
const FOOT = 0.94;
const MIDDLE = 0.504;

export function paintChestScene(ctx: Ctx, w: number, h: number, zone: Zone, shot: ChestShot): void {
  const { age, since, calm } = shot;
  const open = since >= 0;
  const size = Math.max(90, Math.min(zone.w * 1.06, zone.h * 1.05, 470));
  const cx = zone.x + zone.w / 2;
  // centred in its room, footing near the bottom of it
  const floor = zone.y + zone.h / 2 + size * 0.43;
  const mouth = floor - size * 0.5;
  const charge = open ? 1 : clamp01(age / CHEST_OPEN);

  // the camera creeps in while it strains, kicks as it opens, then draws back
  let zoom = 1;
  let jx = 0;
  let jy = 0;
  if (!calm) {
    zoom = open ? 1 + 0.2 * Math.exp(-since * 5) - 0.02 : 1 + 0.16 * charge ** 2;
    const jolt = (t: number, force: number): void => {
      if (t < 0 || t > 0.35) return;
      const k = force * Math.exp(-t * 12) * size;
      jx += Math.sin(t * 90) * k * 0.5;
      jy += Math.cos(t * 70) * k;
    };
    jolt(age - CHEST_DROP, 0.05);
    CHEST_KNOCKS.forEach((at, i) => jolt(age - at, 0.014 + i * 0.008));
    if (open) jolt(since, 0.07);
  }
  const camera = (c: Ctx): void => {
    c.translate(cx + jx, mouth + jy);
    c.scale(zoom, zoom);
    c.translate(-cx, -mouth);
  };

  // the vault: night, a lamp from above, and once open a wheel of gold
  const back = softLayer(w, h);
  back.fillStyle = '#0A1C20';
  back.fillRect(0, 0, w, h);
  halo(back, '#1F7F78', cx, mouth, w * 0.95, h * 0.5, 0.65);
  halo(back, '#FFB52E', cx, mouth, size * (0.75 + 0.35 * charge), size * (0.7 + 0.3 * charge), 0.18 + 0.55 * charge);
  if (open) {
    const rise = easeOut(since / 0.35);
    back.save();
    back.globalCompositeOperation = 'lighter';
    back.globalAlpha = 0.62 - 0.22 * clamp01((since - 0.6) / 0.8);
    spin(back, sunburst('gold', ['255,196,60', '255,232,150'], 18), cx, mouth, Math.hypot(w, h) * 1.25 * rise,
      calm ? 0 : since * 0.35);
    back.restore();
  }
  back.save();
  back.translate(cx, -h * 0.08);
  back.scale(1, -1);
  back.globalAlpha = open ? 0.25 : 0.55 + (calm ? 0 : 0.08 * Math.sin(age * 9));
  back.drawImage(shaftSprite('#FFE7AE'), -size * 0.75, -(floor + h * 0.08), size * 1.5, floor + h * 0.08);
  back.restore();

  // light forcing its way out behind the lid
  if (!calm) {
    back.save();
    camera(back);
    back.globalCompositeOperation = 'lighter';
    if (!open && age > CHEST_KNOCKS[0]) {
      const k = clamp01((age - CHEST_KNOCKS[0]) / (CHEST_OPEN - CHEST_KNOCKS[0]));
      const n = 3 + Math.floor(k * 8);
      for (let i = 0; i < n; i++) {
        const a = (((i * 0.618) % 1) - 0.5) * 3.1 + Math.sin(age * 7 + i * 4) * 0.08;
        const long = size * (0.3 + 0.55 * k) * (0.65 + 0.35 * Math.abs(Math.sin(age * 11 + i * 2.1)));
        shaft(back, '#FFC53C', cx, floor - size * 0.34, a, long, long * 0.2, 0.25 + 0.65 * k);
      }
    }
    if (open) {
      // the column that stands out of the open chest
      const k = easeOutBack(clamp01(since / 0.28));
      const fade = 1 - 0.55 * clamp01((since - 0.5) / 0.9);
      shaft(back, '#FFD24A', cx, mouth + size * 0.1, 0, h * 0.95 * k, size * (1.05 - 0.45 * clamp01(since / 0.8)), 0.95 * fade);
      for (let i = 0; i < 6; i++) {
        const a = (i - 2.5) * 0.34 + Math.sin(since * 1.7 + i) * 0.06;
        shaft(back, i % 2 ? '#FF9FD8' : '#8CF5E0', cx, mouth, a, size * (0.95 + hash(i) * 0.4) * k, size * 0.2, 0.55 * fade);
      }
    }
    back.restore();
  }
  lay(ctx, w, h);

  ctx.save();
  camera(ctx);
  dais(ctx, cx, floor - size * 0.015, size * 0.52, '#12504F', '#3A1C0B');
  floorRing(ctx, cx, floor, size, calm ? -1 : age - CHEST_DROP);

  // the chest itself: a drop, three knocks, ajar, then the lid swinging through its frames
  let frame = 'closed';
  let lift = 0;
  let sx = 1;
  let sy = 1;
  let tilt = 0;
  if (open) {
    frame = calm ? 'open' : since < 0.05 ? 'swing' : since < 0.1 ? 'high' : since < 0.26 ? 'over' : 'open';
    if (!calm) {
      lift = -Math.sin(clamp01(since / 0.36) * Math.PI) * 0.1;
      const s = Math.exp(-since * 7) * Math.cos(since * 24) * 0.2;
      sx = 1 - s;
      sy = 1 + s;
    }
  } else if (!calm) {
    const settle = (t: number, force: number): number => (t < 0 || t > 0.3 ? 0 : force * Math.exp(-11 * t) * Math.cos(24 * t));
    let squash = settle(age - CHEST_DROP, 0.24);
    if (age < CHEST_DROP) {
      const k = age / CHEST_DROP;
      lift = -(1 - k * k) * 1.25;
      sx = 0.9;
      sy = 1.14;
    }
    CHEST_KNOCKS.forEach((at, i) => {
      const p = (age - at) / 0.24;
      if (p > 0 && p < 1) {
        frame = p < 0.7 ? 'peek' : 'closed';
        lift -= Math.sin(p * Math.PI) * (0.04 + i * 0.03);
        tilt += Math.sin(p * TAU) * (0.05 + i * 0.03) * (i % 2 ? -1 : 1);
      }
      squash += settle(age - at - 0.24, 0.08 + i * 0.04);
    });
    if (age >= CHEST_AJAR) {
      frame = 'ajar';
      // a last breath in before it goes
      squash += 0.16 * clamp01((age - (CHEST_OPEN - 0.22)) / 0.22);
    }
    sx *= 1 + squash;
    sy *= 1 - squash;
  } else if (age >= CHEST_AJAR) frame = 'ajar';

  const jitter = !open && !calm && age > CHEST_DROP ? charge ** 3 : 0;
  ctx.save();
  ctx.translate(cx + Math.sin(age * 73) * jitter * size * 0.018, floor + lift * size);
  ctx.rotate(tilt);
  ctx.scale(sx, sy);
  const img = sprite(`chest/${frame}`) ?? sprite(open ? 'chest/open' : 'chest/closed');
  if (img) ctx.drawImage(img, -size * MIDDLE, -size * FOOT, size, size);
  ctx.restore();

  if (!calm) {
    dust(ctx, cx, floor, size, age - CHEST_DROP, 1.3);
    CHEST_KNOCKS.forEach((at, i) => dust(ctx, cx, floor, size, age - at - 0.24, 0.55 + i * 0.2));
    if (open) {
      floorRing(ctx, cx, floor, size, since);
      floorRing(ctx, cx, floor, size, since - 0.16);
      // the hoard: two throws of coin and gem that pile up round the stand
      const spread = Math.min(w * 1.1, size * 2.6, zone.w * 1.3);
      for (let i = 0; i < 56; i++) {
        const wave = i < 36 ? 0.04 : 0.3;
        thrown(ctx, i, since - wave - (i % 8) * 0.018, cx + (hash(i) - 0.5) * size * 0.3, mouth, floor, size, spread);
      }
    }
  }
  if (!open) {
    // the seam and the lock blaze
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    halo(ctx, '#FFF1A8', cx, floor - size * 0.34, size * (0.2 + 0.32 * charge), size * 0.07, charge * charge);
    halo(ctx, '#FFD24A', cx - size * 0.06, floor - size * 0.24, size * 0.14, size * 0.14, charge ** 3);
    ctx.restore();
  }
  for (let i = 0; i < 12; i++) {
    const p = ((calm ? 0.3 : age * 0.55) + i * 0.173) % 1;
    const a = i * 2.39;
    sparkle(ctx, cx + Math.cos(a) * size * 0.56, mouth + Math.sin(a) * size * 0.42,
      Math.sin(p * Math.PI) * size * (open ? 0.04 : 0.022), '#FFF8DC');
  }
  ctx.restore();
}

// ---------- the daily present ----------

export interface GiftShot {
  age: number;
  /** Seconds since it was claimed, or -1. */
  since: number;
  /** Whether there is something to claim: a present already taken stands open and still. */
  ready: boolean;
  calm: boolean;
}

/** The lid stays on for this long after the claim while the box winds itself up. */
export const GIFT_WIND = 0.34;

const BALLOONS = ['#FF5C7A', '#FFC52E', '#2FE6C8', '#5CB8FF', '#FF8A3D'] as const;

function balloon(c: string): HTMLCanvasElement {
  return baked(`balloon-${c}`, 80, 150, (g) => {
    g.strokeStyle = 'rgba(255,244,220,0.8)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(40, 92);
    g.bezierCurveTo(56, 108, 24, 124, 40, 148);
    g.stroke();
    const fill = g.createRadialGradient(28, 28, 4, 40, 46, 46);
    fill.addColorStop(0, '#FFFFFF');
    fill.addColorStop(0.28, c);
    fill.addColorStop(1, c);
    g.fillStyle = fill;
    g.beginPath();
    g.ellipse(40, 46, 33, 41, 0, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(60,10,0,0.25)';
    g.beginPath();
    g.ellipse(46, 54, 26, 32, 0, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.beginPath();
    g.ellipse(27, 29, 7, 12, 0.6, 0, TAU);
    g.fill();
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(40, 85);
    g.lineTo(33, 95);
    g.lineTo(47, 95);
    g.closePath();
    g.fill();
  });
}

const PAPERS = ['#FF4F9E', '#FFC52E', '#FFF27A', '#19F0B4', '#1FDCFF', '#FFF4DC'];

/** Paper shot out of a point, then drifting down. */
function confetti(ctx: Ctx, x: number, y: number, t: number, n: number, reach: number, angle: number, fan: number): void {
  if (t <= 0 || t > 2.2) return;
  const was = ctx.fillStyle;
  for (let i = 0; i < n; i++) {
    const a = angle + (hash(i * 4.7) - 0.5) * fan;
    const v = reach * (0.5 + hash(i * 9.1));
    const drag = (1 - Math.exp(-3 * t)) / 3;
    const px = x + Math.cos(a) * v * drag * 3 + Math.sin(t * 7 + i) * 4;
    const py = y + Math.sin(a) * v * drag * 3 + t * t * reach * 0.28;
    const s = 5 + hash(i * 2.2) * 6;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(t * (hash(i * 6) - 0.5) * 14);
    ctx.fillStyle = PAPERS[i % PAPERS.length]!;
    ctx.fillRect(-s / 2, -s * 0.3, s, s * 0.6 * Math.abs(Math.cos(t * 8 + i)) + 1.5);
    ctx.restore();
  }
  ctx.fillStyle = was;
}

export function paintGiftScene(ctx: Ctx, w: number, h: number, zone: Zone, shot: GiftShot): void {
  const { age, since, ready, calm } = shot;
  const size = Math.max(80, Math.min(zone.w * 0.92, zone.h * 1.16, 420));
  const cx = zone.x + zone.w / 2;
  const floor = zone.y + zone.h / 2 + size * 0.4;
  const middle = floor - size * 0.32;
  const burst = since - GIFT_WIND;
  const open = since >= 0 && burst >= 0;

  // a festival: candy stripes turning behind, balloons drifting up
  const back = softLayer(w, h);
  back.fillStyle = '#7A1C25';
  back.fillRect(0, 0, w, h);
  back.save();
  back.globalAlpha = 0.55;
  spin(back, sunburst('candy', ['255,120,70', '255,184,60'], 20, 0.62), cx, middle, Math.hypot(w, h) * 2,
    calm ? 0 : age * 0.12 + (open ? easeOut(burst / 0.8) * 1.2 : 0));
  back.restore();
  halo(back, '#FFE3A8', cx, middle, size * 0.95, size * 0.85, open ? 0.95 : 0.6);
  if (open && !calm) {
    back.save();
    back.globalCompositeOperation = 'lighter';
    const k = easeOutBack(clamp01(burst / 0.3));
    const fade = 1 - 0.6 * clamp01((burst - 0.4) / 0.8);
    shaft(back, '#FFD24A', cx, floor - size * 0.34, 0, size * 1.6 * k, size * 0.8, fade);
    for (let i = 0; i < 4; i++) {
      shaft(back, i % 2 ? '#FF9FD8' : '#8CF5E0', cx, floor - size * 0.34, (i - 1.5) * 0.55, size * 1.05 * k, size * 0.22, 0.7 * fade);
    }
    back.restore();
  }
  lay(ctx, w, h);
  for (let i = 0; i < 7; i++) {
    const p = ((calm ? 0.45 : age * (0.035 + hash(i) * 0.03)) + hash(i * 3)) % 1;
    const bw = Math.min(w, h) * (0.09 + hash(i * 5) * 0.05);
    const side = i % 2 ? 1 : -1;
    const bx = cx + side * (w * (0.3 + hash(i * 7) * 0.2)) + (calm ? 0 : Math.sin(age + i) * 6);
    ctx.drawImage(balloon(BALLOONS[i % BALLOONS.length]!), bx - bw / 2, h * (1.05 - p * 1.25), bw, bw * 1.875);
  }

  dais(ctx, cx, floor - size * 0.02, size * 0.5, '#9E2740', '#4A0E17');

  const box = sprite('gift/box');
  const lid = sprite('gift/lid');
  const foot = 0.975;
  let lift = 0;
  let sx = 1;
  let sy = 1;
  let tilt = 0;
  let lidUp = 0;
  if (!calm) {
    if (since >= 0 && !open) {
      // winding up: squashes down, shaking harder
      const k = since / GIFT_WIND;
      sx = 1 + 0.18 * k;
      sy = 1 - 0.2 * k;
      tilt = Math.sin(since * 80) * 0.05 * k;
    } else if (open) {
      const s = Math.exp(-burst * 8) * Math.cos(burst * 22) * 0.24;
      sx = 1 - s;
      sy = 1 + s;
      lift = -Math.sin(clamp01(burst / 0.3) * Math.PI) * 0.09;
    } else if (ready) {
      // hopping for attention: two hops, a rest, then a rattle
      const beat = age % 2.6;
      const hop = beat < 0.9 ? Math.abs(Math.sin((beat / 0.9) * TAU)) : 0;
      lift = -hop * 0.1;
      sx = 1 + (hop ? -0.03 : 0.015);
      sy = 1 - (hop ? -0.04 : 0.02);
      if (beat > 1.5 && beat < 2.05) {
        tilt = Math.sin(age * 42) * 0.055;
        lidUp = Math.abs(Math.sin(age * 21)) * 0.035;
      }
    }
  }
  // (a present already taken stands with its lid beside it)
  const taken = !ready && since < 0;
  ctx.save();
  ctx.translate(cx, floor + lift * size);
  ctx.rotate(tilt);
  ctx.scale(sx, sy);
  if (box) ctx.drawImage(box, -size / 2, -size * foot, size, size);
  if (lid && !taken && (!open || calm) && !(calm && since >= 0)) {
    ctx.drawImage(lid, -size / 2, -size * foot - lidUp * size, size, size);
  }
  ctx.restore();
  if (lid && open && !calm && burst < 1.1) {
    // the lid sails off over the top, turning
    ctx.save();
    ctx.translate(cx + burst * size * 0.75, floor - size * 0.52 - burst * size * 2.1 + burst * burst * size * 1.5);
    ctx.rotate(burst * 7);
    ctx.globalAlpha = 1 - clamp01((burst - 0.75) / 0.35);
    ctx.drawImage(lid, -size / 2, -size * 0.46, size, size);
    ctx.restore();
  }
  if (lid && taken) {
    ctx.save();
    ctx.translate(cx + size * 0.34, floor - size * 0.1);
    ctx.rotate(0.5);
    ctx.drawImage(lid, -size * 0.3, -size * 0.3, size * 0.6, size * 0.6);
    ctx.restore();
  }
  if (open && !calm) {
    floorRing(ctx, cx, floor, size, burst);
    confetti(ctx, cx, floor - size * 0.45, burst, 70, Math.max(w, h) * 0.45, -Math.PI / 2, 2.6);
  }
  for (let i = 0; i < 9; i++) {
    const p = ((calm ? 0.3 : age * 0.6) + i * 0.27) % 1;
    const a = i * 2.39;
    sparkle(ctx, cx + Math.cos(a) * size * 0.55, middle + Math.sin(a) * size * 0.42, Math.sin(p * Math.PI) * size * 0.035, '#FFFDF0');
  }
}

// ---------- the level honour ----------

export function paintHonourScene(ctx: Ctx, w: number, h: number, zone: Zone, age: number, calm: boolean): void {
  const size = Math.max(70, Math.min(zone.w * 0.72, zone.h, 330));
  const cx = zone.x + zone.w / 2;
  const cy = zone.y + zone.h / 2;
  const u = age - 0.3; // the moment the trophy lands

  const back = softLayer(w, h);
  back.fillStyle = '#063A3C';
  back.fillRect(0, 0, w, h);
  back.save();
  back.globalAlpha = 0.5;
  spin(back, sunburst('royal', ['255,214,100', '90,230,205'], 24, 0.45), cx, cy, Math.hypot(w, h) * 1.9 * easeOut(age / 0.5),
    calm ? 0 : age * 0.16);
  back.restore();
  halo(back, '#FFD75A', cx, cy, size * 0.85, size * 0.85, 0.85);
  lay(ctx, w, h);

  // a wreath that grows round from the foot
  const grown = calm ? 1 : easeOut((age - 0.35) / 0.5);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      if (i / 9 > grown) break;
      const a = Math.PI / 2 + side * (0.28 + i * 0.25);
      const x = cx + Math.cos(a) * size * 0.5;
      const y = cy + Math.sin(a) * size * 0.47;
      for (const out of [-0.55, 0.55]) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a + side * (Math.PI / 2) + out * side);
        ctx.fillStyle = out < 0 ? '#FFD65C' : '#D99A1E';
        ctx.beginPath();
        ctx.ellipse(size * 0.045, 0, size * 0.062 * (1 - i * 0.035), size * 0.022, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // the trophy drops in from above and rings out
  const trophy = sprite('icon/trophy');
  const k = calm ? 1 : clamp01(age / 0.3);
  const squash = calm || u < 0 ? 0 : Math.exp(-u * 8) * Math.cos(u * 24) * 0.22;
  const s = size * 0.68 * (calm ? 1 : 1 + (1 - k) * 0.9);
  ctx.save();
  ctx.translate(cx, cy + size * 0.32 - (1 - k * k) * size * 1.1);
  ctx.scale(1 + squash, 1 - squash);
  if (trophy) ctx.drawImage(trophy, -s / 2, -s * 0.94, s, s);
  ctx.restore();

  if (calm) return;
  floorRing(ctx, cx, cy + size * 0.32, size, u);
  // three stars slam in over it
  for (let i = 0; i < 3; i++) {
    const t = age - 0.55 - i * 0.14;
    if (t <= 0) continue;
    const pop = easeOutBack(clamp01(t / 0.28));
    const star = sprite('icon/star');
    const r = size * (i === 1 ? 0.24 : 0.19);
    const x = cx + (i - 1) * size * 0.28;
    const y = cy - size * (i === 1 ? 0.5 : 0.41);
    if (star) spin(ctx, star, x, y, r * (2 - pop), (1 - pop) * 2 + (i - 1) * 0.2);
    if (t < 0.4) sparkle(ctx, x, y, r * Math.sin((t / 0.4) * Math.PI) * 0.9, '#FFFFFF');
  }
  // cannons from both foot corners, and gold leaf drifting down
  const reach = Math.max(w, h) * 0.5;
  confetti(ctx, -8, h * 0.86, age - 0.34, 42, reach, -1.15, 0.8);
  confetti(ctx, w + 8, h * 0.86, age - 0.34, 42, reach, -Math.PI + 1.15, 0.8);
  for (let i = 0; i < 26; i++) {
    const p = (age * (0.09 + hash(i) * 0.1) + hash(i * 3.7)) % 1;
    sparkle(ctx, hash(i * 9.3) * w, p * h, (3 + hash(i * 5) * 6) * Math.sin(p * Math.PI), i % 3 ? '#FFD65C' : '#FFF6D0');
  }
}
