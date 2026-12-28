/**
 * Coins, rubble and gold figures shared by the frenzy, the streak and the Mega rock. Everything comes
 * out of fixed pools, and the pictures are painted while the bench is idle, so nothing is made mid-hit.
 */
import { displayFont, INK } from '../shared/theme';
import { clamp, rand, TAU, type Ctx } from './fxMath';
import { coinSprite } from './fxSprites';
import { makeCanvas } from './geodeUtil';
import { sprite } from './sprites';

type Picture = HTMLCanvasElement | HTMLImageElement;

const motion = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
  ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
/** Reduced motion: no slow motion, no shaking, half the confetti. */
export const calm = (): boolean => motion?.matches ?? false;

// ---------------------------------------------------------------- figures

const GLYPHS = '0123456789.,KMBTQai+×%';
const GLYPH_PX = 60;
const glyphs = new Map<string, { img: HTMLCanvasElement; w: number }>();

function goldFace(c: Ctx, text: string, x: number, y: number, px: number): void {
  c.font = displayFont(px);
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.strokeStyle = INK;
  c.lineWidth = px * 0.24;
  c.strokeText(text, x, y + px * 0.07);
  c.strokeText(text, x, y);
  const g = c.createLinearGradient(0, y - px * 0.38, 0, y + px * 0.38);
  g.addColorStop(0, '#FFFBE0');
  g.addColorStop(0.45, '#FFE05A');
  g.addColorStop(1, '#FF9A12');
  c.fillStyle = g;
  c.fillText(text, x, y);
}

/** One gold figure each, so a running total is a row of copies and never a repaint. */
export function bakeGlyphs(): void {
  if (glyphs.size) return;
  const probe = makeCanvas(1, 1).getContext('2d');
  if (!probe) return;
  probe.font = displayFont(GLYPH_PX);
  for (const ch of GLYPHS) {
    const w = probe.measureText(ch).width;
    const img = makeCanvas(Math.ceil(w + GLYPH_PX * 0.3), Math.ceil(GLYPH_PX * 1.25));
    const c = img.getContext('2d')!;
    c.textAlign = 'center';
    goldFace(c, ch, img.width / 2, GLYPH_PX * 0.6, GLYPH_PX);
    glyphs.set(ch, { img, w: w * 0.98 });
  }
}

export function figuresWidth(text: string, px: number): number {
  let w = 0;
  for (let i = 0; i < text.length; i++) w += glyphs.get(text[i]!)?.w ?? GLYPH_PX * 0.3;
  return (w * px) / GLYPH_PX;
}

/** A number in gold figures, centred on (x, y). Later figures overlap the ink of earlier ones cleanly. */
export function drawFigures(ctx: Ctx, text: string, x: number, y: number, px: number): void {
  const k = px / GLYPH_PX;
  let at = x - figuresWidth(text, px) / 2;
  for (let i = 0; i < text.length; i++) {
    const g = glyphs.get(text[i]!);
    if (!g) continue;
    ctx.drawImage(g.img, at + (g.w * k) / 2 - (g.img.width * k) / 2, y - (GLYPH_PX * 0.6) * k, g.img.width * k, g.img.height * k);
    at += g.w * k;
  }
}

// ---------------------------------------------------------------- pictures made ahead

/** A word in a dark plate with a brass rim, or bare. Sized in stage pixels, painted at three times that. */
export interface Words { img: HTMLCanvasElement; w: number; h: number }
const words = new Map<string, Words>();

export function bakeWords(text: string, px: number, plate = false, icon: string | null = null): Words | null {
  const key = `${text}|${px}|${plate}|${icon}`;
  const have = words.get(key);
  if (have) return have;
  const probe = makeCanvas(1, 1).getContext('2d');
  if (!probe) return null;
  probe.font = displayFont(px);
  const pic = icon ? sprite(icon) : null;
  if (icon && !pic) return null;
  const room = pic ? px * 1.5 : 0;
  const w = Math.ceil(probe.measureText(text).width + px * (plate ? 1.1 : 0.4) + room);
  const h = Math.ceil(px * (plate ? 1.75 : 1.4));
  const q = 3;
  const img = makeCanvas(w * q, h * q);
  const c = img.getContext('2d')!;
  c.scale(q, q);
  if (plate) {
    c.beginPath();
    c.roundRect(2, 2, w - 4, h - 4, h * 0.36);
    c.fillStyle = 'rgba(24,11,4,0.86)';
    c.fill();
    c.strokeStyle = '#D9A441';
    c.lineWidth = 2;
    c.stroke();
  }
  if (pic) c.drawImage(pic, px * 0.35, h / 2 - px * 0.75, px * 1.5, px * 1.5);
  c.textAlign = 'center';
  goldFace(c, text, w / 2 + room / 2, h / 2, px);
  const made = { img, w, h };
  words.set(key, made);
  return made;
}

export function drawWords(ctx: Ctx, w: Words | null, x: number, y: number, scale = 1): void {
  if (w) ctx.drawImage(w.img, x - (w.w * scale) / 2, y - (w.h * scale) / 2, w.w * scale, w.h * scale);
}

/** Dark cracks with a thin bright core, opening over a rock's face, in a square 2 radii wide. More branches with each stage. */
const cracks: HTMLCanvasElement[] = [];
export function crackPicture(stage: number): HTMLCanvasElement {
  const i = clamp(stage, 0, 1);
  if (cracks[i]) return cracks[i]!;
  const px = 300;
  const img = makeCanvas(px, px);
  const c = img.getContext('2d')!;
  c.translate(px / 2, px / 2);
  c.lineCap = 'round';
  c.lineJoin = 'miter';
  const arms = i ? 6 : 3;
  const trace = (): void => {
    c.beginPath();
    for (let a = 0; a < arms; a++) {
      let x = 6;
      let y = -26;
      const out = (a / arms) * TAU + 0.6 + (a % 2) * 0.35;
      c.moveTo(x, y);
      const n = 3 + (a % 3);
      for (let s = 0; s < n; s++) {
        // sharp turns to one side and the other, as stone breaks
        const dir = out + (s % 2 ? 0.75 : -0.6) * (0.7 + ((a * 3 + s) % 3) * 0.22);
        const len = 34 - s * 5 + ((a * 5 + s * 7) % 3) * 6;
        x += Math.cos(dir) * len;
        y += Math.sin(dir) * len * 0.9;
        c.lineTo(x, y);
      }
    }
  };
  for (const [color, w] of [['rgba(90,42,4,0.35)', 13], ['#5A2A04', 9], ['#FFE9A0', 1.8]] as const) {
    c.strokeStyle = color;
    c.lineWidth = w;
    trace();
    c.stroke();
  }
  return (cracks[i] = img);
}

// ---------------------------------------------------------------- coins and rubble

interface Bit {
  on: boolean; img: Picture | null; coin: boolean;
  x: number; y: number; vx: number; vy: number; rot: number; vr: number; size: number; age: number; life: number;
}

const G = 1500;

export class GoldSpray {
  private readonly bits: Bit[];
  private cursor = 0;
  private coin: Picture | null = null;

  constructor(size: number) {
    this.bits = Array.from({ length: size }, () => ({
      on: false, img: null, coin: false, x: 0, y: 0, vx: 0, vy: 0, rot: 0, vr: 0, size: 0, age: 0, life: 1,
    }));
  }

  bake(): void {
    this.coin = coinSprite();
  }

  private throwOne(x: number, y: number, speed: number, spread: number, size: number, img: Picture | null, coin: boolean): void {
    if (!img) return;
    const b = this.bits[this.cursor]!;
    this.cursor = (this.cursor + 1) % this.bits.length;
    const a = -Math.PI / 2 + rand(-spread, spread);
    const v = speed * rand(0.55, 1.1);
    b.on = true;
    b.img = img;
    b.coin = coin;
    b.x = x + rand(-size, size);
    b.y = y + rand(-size, size) * 0.5;
    b.vx = Math.cos(a) * v;
    b.vy = Math.sin(a) * v;
    b.rot = rand(0, TAU);
    b.vr = rand(-12, 12);
    b.size = size * rand(0.8, 1.2);
    b.age = 0;
    b.life = rand(0.6, 0.95);
  }

  coins(n: number, x: number, y: number, size: number, speed = 520, spread = 0.75): void {
    for (let i = 0; i < n; i++) this.throwOne(x, y, speed, spread, size, this.coin, true);
  }

  rubble(n: number, x: number, y: number, size: number, from: readonly (Picture | null)[], speed = 380, spread = 1.4): void {
    for (let i = 0; i < n; i++) this.throwOne(x, y, speed, spread, size, from[i % from.length] ?? null, false);
  }

  clear(): void {
    for (const b of this.bits) b.on = false;
  }

  update(dt: number): void {
    for (const b of this.bits) {
      if (!b.on) continue;
      b.age += dt;
      if (b.age >= b.life) {
        b.on = false;
        continue;
      }
      b.vy += G * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rot += b.vr * dt;
    }
  }

  draw(ctx: Ctx): void {
    for (const b of this.bits) {
      if (!b.on || !b.img) continue;
      ctx.globalAlpha = Math.min(1, (b.life - b.age) * 6);
      if (b.coin) {
        // a coin turns about its own axis: squeezing it is cheaper than rotating, and reads better
        const w = b.size * (0.25 + 0.75 * Math.abs(Math.cos(b.rot)));
        ctx.drawImage(b.img, b.x - w / 2, b.y - b.size / 2, w, b.size);
      } else {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        ctx.drawImage(b.img, -b.size / 2, -b.size / 2, b.size, b.size);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }
}

/** Fades the plate and the side buttons away while something needs the whole stage (chrome.css). */
export function claimStage(name: 'frenzy' | 'mega', on: boolean): void {
  if (typeof document !== 'undefined') document.getElementById('shell')?.toggleAttribute(`data-${name}`, on);
}

/** Runs its jobs one a frame, and only while nothing on the bench would notice. */
export class IdleBaker {
  private next = 0;
  constructor(private readonly jobs: ReadonlyArray<() => boolean>) {}

  tick(idle: boolean): void {
    if (idle && this.next < this.jobs.length && this.jobs[this.next]!()) this.next++;
  }

  /** Too late to wait: whatever is still missing is made now. */
  finish(): void {
    for (; this.next < this.jobs.length; this.next++) this.jobs[this.next]!();
  }

  reset(): void {
    this.next = 0;
  }
}
