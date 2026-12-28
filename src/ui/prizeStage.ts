/**
 * The one lit stage every prize is shown on: a stone plinth banded with brass, light falling from
 * the flies in soft shafts, haze at its foot, drifting sparkle, and shards and paper thrown by how
 * great the prize is. Every picture is cut once and only moved, turned and faded afterwards.
 */
import { glowSprite, puffSprite, SPLINTER_H, SPLINTER_W, splinterSprite } from '../render/fxSprites';
import { displayFont, INK } from '../shared/theme';
import type { Reward } from '../shared/types';
import { clamp01, easeOut } from './art';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

export const hash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const rgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h.slice(0, 6), 16);
  return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [255, 210, 63];
};
/** `hex` moved toward another colour. */
export const mix = (hex: string, toward: string, k: number, alpha = 1): string => {
  const a = rgb(hex);
  const b = rgb(toward);
  return `rgba(${a.map((v, i) => Math.round(v + (b[i]! - v) * k)).join(',')},${alpha})`;
};

// ---------- pictures cut once ----------
const cut = new Map<string, HTMLCanvasElement>();
/** Pictures that carry a colour or a number of their own: only the newest are kept. */
const KEEP = 72;

export function baked(key: string, w: number, h: number, paint: (c: Ctx) => void): HTMLCanvasElement {
  let s = cut.get(key);
  if (!s) {
    if (cut.size >= KEEP) cut.delete(cut.keys().next().value!);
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

export function softLayer(w: number, h: number): Ctx {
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

export function lay(ctx: Ctx, w: number, h: number): void {
  ctx.drawImage(softCanvas!, 0, 0, w, h);
}

export function halo(ctx: Ctx, color: string, x: number, y: number, rx: number, ry: number, a: number): void {
  if (a <= 0.01) return;
  const was = ctx.globalAlpha;
  ctx.globalAlpha = was * Math.min(1, a);
  ctx.drawImage(glowSprite(color), x - rx, y - ry, rx * 2, ry * 2);
  ctx.globalAlpha = was;
}

// ---------- how great a prize is ----------
/** 0 an everyday prize, 1 a good one, 2 a great one, 3 the rarest. */
export type Grand = 0 | 1 | 2 | 3;

export const worthOf = (r: Reward): Grand => {
  switch (r.kind) {
    case 'hammer': case 'workshop': case 'skin': return 3;
    case 'egg': return r.epic ? 3 : 2;
    case 'forge': return 2;
    case 'buddy': return r.amount === 1 ? 2 : 0; // Pip's egg
    case 'fever': return 2;
    case 'gems': return r.amount >= 25 ? 2 : r.amount >= 5 ? 1 : 0;
    case 'chest': case 'keys': return r.amount >= 3 ? 2 : 1;
    case 'boost': return 1;
    default: return 0;
  }
};

/** The greatest prize sets the size of the show; a full hand lifts it one step. */
export function grandeur(rewards: readonly Reward[]): Grand {
  const top = rewards.reduce((m, r) => Math.max(m, worthOf(r)), 0);
  return Math.min(3, top + (rewards.length >= 4 && top < 3 ? 1 : 0)) as Grand;
}

export const GRAND_PAPER = [22, 40, 70, 110] as const;
export const GRAND_SHARDS = [9, 16, 28, 44] as const;

// ---------- the light, which takes the colour of the prize ----------
export interface Light {
  from: string;
  to: string;
  /** Age of the scene when it began to turn. */
  at: number;
}

export const lightNow = (l: Light, age: number): number => clamp01((age - l.at) / 0.3);

/** A soft body of light in the colour the stage has now. */
export function lightHalo(ctx: Ctx, l: Light, age: number, x: number, y: number, rx: number, ry: number, a: number): void {
  const k = lightNow(l, age);
  halo(ctx, l.from, x, y, rx, ry, a * (1 - k));
  halo(ctx, l.to, x, y, rx, ry, a * k);
}

/** One wide cone of dusty light: narrow in the flies, broad on the boards, soft at both edges. */
const cone = (): HTMLCanvasElement => baked('cone', 256, 256, (c) => {
  for (let i = 0; i < 12; i++) {
    const k = i / 11;
    const foot = 128 * (0.4 + 0.6 * k);
    const head = 128 * (0.05 + 0.1 * k);
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, 'rgba(255,248,222,0.16)');
    g.addColorStop(0.6, 'rgba(255,240,196,0.075)');
    g.addColorStop(1, 'rgba(255,236,186,0)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(128 - head, 0);
    c.lineTo(128 + head, 0);
    c.lineTo(128 + foot, 256);
    c.lineTo(128 - foot, 256);
    c.fill();
  }
});

/** Uneven shafts inside the cone; two of these swaying against each other read as moving dust. */
const fan = (hue: string): HTMLCanvasElement => baked(`fan-${hue}`, 320, 320, (c) => {
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 9; i++) {
    const at = -0.8 + (i / 8) * 1.6 + (hash(i * 3) - 0.5) * 0.12;
    const wide = 0.05 + hash(i * 7) * 0.075;
    const strong = 0.1 + hash(i * 11) * 0.12;
    const tone = i % 3 ? mix(hue, '#fff2cc', 0.55, 1) : mix(hue, '#ffffff', 0.2, 1);
    for (const edge of [1, 0.55, 0.25]) {
      const g = c.createLinearGradient(0, 0, 0, 320);
      const ink = tone.slice(5, tone.lastIndexOf(','));
      g.addColorStop(0, `rgba(${ink},${strong})`);
      g.addColorStop(0.7, `rgba(${ink},${strong * 0.5})`);
      g.addColorStop(1, `rgba(${ink},0)`);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(160 + at * 12 - 4 * edge, 0);
      c.lineTo(160 + at * 12 + 4 * edge, 0);
      c.lineTo(160 + (at + wide * edge) * 160, 320);
      c.lineTo(160 + (at - wide * edge) * 160, 320);
      c.fill();
    }
  }
});

/**
 * Light from the flies onto the plinth. Goes into the soft layer. `power` 0..1.
 */
export function overhead(
  back: Ctx, x: number, floor: number, spread: number, l: Light, age: number, power: number, calm: boolean,
): void {
  if (power <= 0.01) return;
  const k = lightNow(l, age);
  const top = -floor * 0.06;
  const long = floor - top + spread * 0.12;
  back.save();
  back.globalCompositeOperation = 'lighter';
  const was = back.globalAlpha;
  back.globalAlpha = was * power;
  back.drawImage(cone(), x - spread * 1.15, top, spread * 2.3, long);
  for (const side of [-1, 1]) {
    back.save();
    back.translate(x, top);
    back.rotate(calm ? 0 : Math.sin(age * 0.55 + side) * 0.055 * side);
    const wide = spread * (side < 0 ? 2.5 : 1.9);
    const fade = calm ? 0.7 : 0.62 + 0.22 * Math.sin(age * 0.9 + side * 1.7);
    if (k < 1) {
      back.globalAlpha = was * power * fade * (1 - k);
      back.drawImage(fan(l.from), (-wide / 2) * side, 0, wide * side, long * 1.04);
    }
    if (k > 0) {
      back.globalAlpha = was * power * fade * k;
      back.drawImage(fan(l.to), (-wide / 2) * side, 0, wide * side, long * 1.04);
    }
    back.restore();
  }
  back.restore();
  // where it falls
  lightHalo(back, l, age, x, floor, spread * 1.35, spread * 0.42, 0.75 * power);
}

/** Low haze rolling round the foot of the plinth (soft layer). */
export function haze(back: Ctx, x: number, floor: number, spread: number, color: string, age: number, a: number, calm: boolean): void {
  const puff = puffSprite(color);
  const was = back.globalAlpha;
  for (let i = 0; i < 5; i++) {
    const p = ((calm ? 0.3 : age * 0.045) + i * 0.2) % 1;
    const wide = spread * (1.5 + hash(i) * 0.7);
    back.globalAlpha = was * a * Math.sin(p * Math.PI);
    back.drawImage(puff, x + (p - 0.5) * spread * 3.4 - wide / 2, floor - wide * 0.05 + hash(i * 4) * spread * 0.2, wide, wide * 0.4);
  }
  back.globalAlpha = was;
}

// ---------- the plinth ----------
const PW = 560;
const PH = 190;
const TOP_Y = 48;
const TOP_R = 190;

/** The stand under every prize; `rx` is half the width of its top plate, which lies at `floor`. */
export function plinth(ctx: Ctx, hue: string, x: number, floor: number, rx: number): void {
  const img = baked(`plinth-${hue}`, PW, PH, (c) => {
    const X = PW / 2;
    const flat = 0.19;
    const shadow = c.createRadialGradient(X, 0, 40, X, 0, 280);
    shadow.addColorStop(0, 'rgba(0,0,0,0.62)');
    shadow.addColorStop(0.8, 'rgba(0,0,0,0.42)');
    shadow.addColorStop(1, 'rgba(0,0,0,0)');
    c.save();
    c.translate(0, 138);
    c.scale(1, 0.18);
    c.fillStyle = shadow;
    c.fillRect(0, -280, PW, 560);
    c.restore();
    c.lineWidth = 2.5;
    const step = (y: number, r: number, deep: number, wall: readonly [string, string, string], face: string | CanvasGradient): void => {
      const ry = r * flat;
      const g = c.createLinearGradient(X - r, 0, X + r, 0);
      g.addColorStop(0, wall[0]);
      g.addColorStop(0.2, wall[1]);
      g.addColorStop(0.36, wall[2]);
      g.addColorStop(0.56, wall[1]);
      g.addColorStop(1, wall[0]);
      c.fillStyle = g;
      c.strokeStyle = 'rgba(14,6,2,0.85)';
      c.beginPath();
      c.moveTo(X - r, y);
      c.lineTo(X - r, y + deep);
      c.ellipse(X, y + deep, r, ry, 0, Math.PI, 0, true);
      c.lineTo(X + r, y);
      c.closePath();
      c.fill();
      c.stroke();
      const lip = c.createLinearGradient(X - r, 0, X + r, 0);
      lip.addColorStop(0, '#7a4a10');
      lip.addColorStop(0.34, '#fff2b4');
      lip.addColorStop(0.62, '#e0a035');
      lip.addColorStop(1, '#6a3d0a');
      c.fillStyle = lip;
      c.beginPath();
      c.ellipse(X, y, r, ry, 0, 0, TAU);
      c.fill();
      c.stroke();
      c.fillStyle = face;
      c.beginPath();
      c.ellipse(X, y - 0.5, r * 0.955, ry * 0.9, 0, 0, TAU);
      c.fill();
    };
    const stone = [mix(hue, '#021012', 0.94), mix(hue, '#0d3f42', 0.86), mix(hue, '#4fb0a8', 0.7)] as const;
    step(104, 264, 26, stone, mix(hue, '#062c30', 0.88));
    step(76, 226, 20, ['#5a3208', '#e09a2c', '#fff3bd'], '#2b1608');
    // bright studs round the brass band
    for (let i = 0; i < 13; i++) {
      const a = Math.PI * (0.06 + (i / 12) * 0.88);
      const sx = X + Math.cos(a) * 226;
      const sy = 87 + Math.sin(a) * 226 * flat;
      c.fillStyle = 'rgba(60,24,2,0.8)';
      c.beginPath();
      c.arc(sx, sy, 6.4, 0, TAU);
      c.fill();
      c.fillStyle = mix(hue, '#ffffff', 0.25);
      c.beginPath();
      c.arc(sx, sy, 4.6, 0, TAU);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.9)';
      c.beginPath();
      c.arc(sx - 1.4, sy - 1.6, 1.5, 0, TAU);
      c.fill();
    }
    c.save();
    c.translate(X, TOP_Y);
    c.scale(1, flat);
    const top = c.createRadialGradient(0, 0, 0, 0, 0, TOP_R);
    top.addColorStop(0, mix(hue, '#ffffff', 0.72));
    top.addColorStop(0.36, mix(hue, '#ffffff', 0.12));
    top.addColorStop(0.72, mix(hue, '#0b3a3d', 0.62));
    top.addColorStop(1, mix(hue, '#04191c', 0.86));
    c.restore();
    step(TOP_Y, TOP_R, 18, stone, mix(hue, '#0b3a3d', 0.7));
    c.save();
    c.translate(X, TOP_Y - 0.5);
    c.scale(1, flat);
    c.fillStyle = top;
    c.beginPath();
    c.arc(0, 0, TOP_R * 0.94, 0, TAU);
    c.fill();
    c.restore();
    c.strokeStyle = mix(hue, '#fff6d0', 0.6, 0.95);
    c.lineWidth = 3;
    c.beginPath();
    c.ellipse(X, TOP_Y, TOP_R * 0.76, TOP_R * 0.76 * flat, 0, 0, TAU);
    c.stroke();
  });
  const s = rx / TOP_R;
  ctx.drawImage(img, x - (PW / 2) * s, floor - TOP_Y * s, PW * s, PH * s);
}

// ---------- in front of it ----------
/** Sparkle sinking slowly through the light. */
export function drift(ctx: Ctx, w: number, floor: number, x: number, spread: number, hue: string, age: number, n: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const warm = glowSprite('#FFF4DC');
  const tone = glowSprite(hue);
  for (let i = 0; i < n; i++) {
    const p = (age * (0.035 + hash(i * 3) * 0.04) + hash(i * 5)) % 1;
    const reach = i % 3 ? spread * (0.35 + p * 1.1) : w * 0.55;
    const px = x + (hash(i * 9) - 0.5) * 2 * reach + Math.sin(age * 0.8 + i) * 9;
    const size = (3 + hash(i * 13) * 7) * (0.75 + 0.25 * Math.sin(age * 3 + i * 2));
    ctx.globalAlpha = Math.sin(p * Math.PI) * 0.9;
    ctx.drawImage(i % 2 ? tone : warm, px - size, floor * (p * 1.05) - size, size * 2, size * 2);
  }
  ctx.restore();
}

/** Splinters of cut crystal thrown out of (x, y), falling and tumbling. */
export function shards(ctx: Ctx, x: number, y: number, t: number, n: number, reach: number, hues: readonly string[]): void {
  if (t <= 0 || t > 1.7 || n < 1) return;
  const was = ctx.globalAlpha;
  const fade = clamp01((1.7 - t) / 0.5);
  const run = (1 - Math.exp(-2.6 * t)) / 2.6;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (hash(i * 4.1) - 0.5) * 3.6;
    const v = reach * (1.5 + hash(i * 8.3) * 2.2);
    const size = reach * (0.07 + hash(i * 2.9) * 0.085);
    ctx.save();
    ctx.globalAlpha = was * fade;
    ctx.translate(x + Math.cos(a) * v * run, y + Math.sin(a) * v * run + t * t * reach * 1.15);
    ctx.rotate(a + Math.PI / 2 + t * (hash(i * 6.7) - 0.5) * 11);
    ctx.drawImage(splinterSprite(hues[i % hues.length]!), -size * (SPLINTER_W / SPLINTER_H), -size, size * 2 * (SPLINTER_W / SPLINTER_H), size * 2);
    ctx.restore();
  }
  ctx.globalAlpha = was;
}

/** The dark of the house round the lit stage. */
export function shade(ctx: Ctx, w: number, h: number, end = h): void {
  ctx.drawImage(baked('shade', 96, 192, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 192);
    g.addColorStop(0, 'rgba(6,3,2,0.5)');
    g.addColorStop(0.16, 'rgba(6,3,2,0)');
    g.addColorStop(0.7, 'rgba(6,3,2,0)');
    g.addColorStop(1, 'rgba(6,3,2,0.66)');
    c.fillStyle = g;
    c.fillRect(0, 0, 96, 192);
    for (const side of [0, 96]) {
      const e = c.createLinearGradient(side, 0, 48, 0);
      e.addColorStop(0, 'rgba(6,3,2,0.42)');
      e.addColorStop(0.7, 'rgba(6,3,2,0)');
      c.fillStyle = e;
      c.fillRect(side ? 48 : 0, 0, 48, 192);
    }
  }), 0, 0, 96, (192 * end) / h, 0, 0, w, end);
}

/** A star of hard light for the instant something lands. `t` in seconds since. */
export function impact(ctx: Ctx, x: number, y: number, r: number, t: number): void {
  if (t < 0 || t > 0.34) return;
  const k = t / 0.34;
  const img = baked('impact', 256, 256, (c) => {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + hash(i) * 0.2;
      const long = 128 * (0.55 + hash(i * 3) * 0.45);
      const g = c.createRadialGradient(128, 128, 6, 128, 128, long);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(1, 'rgba(255,240,190,0)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(128, 128);
      c.arc(128, 128, long, a - 0.06, a + 0.06);
      c.fill();
    }
  });
  const s = r * (0.55 + 0.75 * easeOut(k));
  ctx.save();
  ctx.globalAlpha *= (1 - k) ** 1.4;
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(img, x - s, y - s, s * 2, s * 2);
  ctx.restore();
}

export const PLATE_W = 420;
export const PLATE_H = 300;

/** The level as a struck gold stamp: the word over it, deep edges, a bright upper half. */
export function levelStamp(level: number): HTMLCanvasElement {
  return baked(`level-${level}`, PLATE_W, PLATE_H, (c) => {
    const text = String(level);
    const px = text.length > 2 ? 158 : 200;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    const X = PLATE_W / 2;
    const Y = 188;
    c.font = displayFont(px);
    c.lineWidth = px * 0.2;
    c.strokeStyle = INK;
    c.strokeText(text, X, Y + 9);
    c.strokeText(text, X, Y);
    c.fillStyle = '#8A4206';
    c.fillText(text, X, Y + 9);
    const g = c.createLinearGradient(0, Y - px * 0.4, 0, Y + px * 0.4);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.42, '#FFF0A0');
    g.addColorStop(0.5, '#FFCB34');
    g.addColorStop(1, '#F08C12');
    c.fillStyle = g;
    c.fillText(text, X, Y);
    c.font = displayFont(56);
    c.lineWidth = 15;
    c.strokeStyle = INK;
    c.strokeText('LEVEL', X, 54);
    c.fillStyle = '#FFF6DC';
    c.fillText('LEVEL', X, 54);
  });
}
