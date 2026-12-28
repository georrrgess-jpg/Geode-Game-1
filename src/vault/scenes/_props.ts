/** What the two workshop scenes, Epic and Legendary, share: time, light painted once, and a fixed box of particles. */
import { clamp, hash, TAU, type Ctx } from '../../render/fxMath';
import type { SceneStage, VaultScene } from './types';

/** A copy of a skin already owned plays the short form: the stage says so with `short`. */
export interface CopyStage extends SceneStage {
  short?: boolean;
  /** How full the bar to the next star is, before and after, 0 to 1. */
  stars?: { from: number; to: number };
}
export interface SceneModule extends VaultScene {
  shortSeconds: number;
}
export const SHORT = 1.6;

/** 0 before `a`, 1 after `b`. */
export const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a), 0, 1);
export const smooth = (k: number): number => k * k * (3 - 2 * k);
export const out = (k: number): number => 1 - (1 - k) ** 3;
/** Up and down again between a and b. */
export const hump = (t: number, a: number, b: number): number => Math.sin(Math.PI * seg(t, a, b));
/** A blow at `at`: at once full, then it rings out over `life`. */
export const thud = (t: number, at: number, life: number): number => (t < at || t > at + life ? 0 : (1 - (t - at) / life) ** 2);

export type Pic = CanvasImageSource | null;

/** A canvas made while the scene is built. Null where the browser has none to give. */
export function plate(w: number, h: number, paint: (g: Ctx) => void): HTMLCanvasElement | null {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const g = c.getContext('2d');
  if (!g) return null;
  paint(g);
  return c;
}

const rgba = (hex: string, a: number): string => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

/** A soft round light, small on purpose: it has no detail to lose. */
export const lightDisc = (color: string, core = '#ffffff', coreAt = 0): HTMLCanvasElement | null =>
  plate(96, 96, (g) => {
    const f = g.createRadialGradient(48, 48, 0, 48, 48, 48);
    if (coreAt > 0) f.addColorStop(0, rgba(core, 1));
    f.addColorStop(coreAt, rgba(color, 0.95));
    f.addColorStop(coreAt + (1 - coreAt) * 0.35, rgba(color, 0.42));
    f.addColorStop(coreAt + (1 - coreAt) * 0.7, rgba(color, 0.1));
    f.addColorStop(1, rgba(color, 0));
    g.fillStyle = f;
    g.fillRect(0, 0, 96, 96);
  });

/** Draw about a middle point. `additive` light must be asked for by the caller, once for many. */
export function put(c: Ctx, img: Pic, x: number, y: number, w: number, h = w, alpha = 1): void {
  if (!img || alpha <= 0.004 || w <= 0 || h <= 0) return;
  c.globalAlpha = alpha < 1 ? alpha : 1;
  c.drawImage(img, x - w / 2, y - h / 2, w, h);
  c.globalAlpha = 1;
}

/** The same with a turn about the point, and a stretch; negative widths mirror. */
export function turned(c: Ctx, img: Pic, x: number, y: number, w: number, h: number, angle: number, alpha = 1): void {
  if (!img || alpha <= 0.004) return;
  c.save();
  c.translate(x, y);
  if (angle) c.rotate(angle);
  if (w < 0) c.scale(-1, 1);
  c.globalAlpha *= alpha < 1 ? alpha : 1;
  c.drawImage(img, -Math.abs(w) / 2, -h / 2, Math.abs(w), h);
  c.restore();
}

const MOST = 150;

/** Kinds of particle: a glowing dot, a spark with a tail, a tumbling chip, a turning coin, a soft puff. */
export type BitKind = 0 | 1 | 2 | 3 | 4;
export const DOT = 0;
export const SPARK = 1;
export const CHIP = 2;
export const COIN = 3;
export const PUFF = 4;

interface Bit {
  on: boolean;
  kind: BitKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  g: number;
  drag: number;
  size: number;
  age: number;
  life: number;
  spin: number;
  seed: number;
  /** It bounces off this line; none below zero. */
  floor: number;
  color: number;
}

export interface Bits {
  add(kind: BitKind, x: number, y: number, vx: number, vy: number, life: number, size: number, color: number, g?: number, drag?: number, floor?: number): void;
  step(dt: number): void;
  /** Draws the kinds named, so that some can lie behind a thing and others before it. */
  draw(c: Ctx, coins: boolean): void;
  clear(): void;
}

/** At most 150 at once, made beforehand. `colors` are used by number; `dots` are their lights. */
export function createBits(colors: readonly string[], lean: boolean, coin: Pic = null): Bits {
  const pool: Bit[] = Array.from({ length: lean ? 70 : MOST }, (_, i) => (
    { on: false, kind: 0, x: 0, y: 0, vx: 0, vy: 0, g: 0, drag: 0, size: 1, age: 0, life: 1, spin: 0, seed: i, floor: -1, color: 0 }));
  const dots = colors.map((c) => lightDisc(c, '#ffffff', 0.12));
  let next = 0;
  let salt = 1;
  return {
    add(kind, x, y, vx, vy, life, size, color, g = 0, drag = 0, floor = -1) {
      const b = pool[next]!;
      next = (next + 1) % pool.length;
      salt += 1;
      Object.assign(b, { on: true, kind, x, y, vx, vy, g, drag, size, age: 0, life, spin: hash(salt) * 16 - 8, seed: salt, floor, color: color % colors.length });
    },
    step(dt) {
      for (const b of pool) {
        if (!b.on) continue;
        b.age += dt;
        if (b.age >= b.life) { b.on = false; continue; }
        const slow = Math.max(0, 1 - b.drag * dt);
        b.vx *= slow;
        b.vy = b.vy * slow + b.g * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.floor > 0 && b.y > b.floor && b.vy > 0) {
          b.y = b.floor;
          b.vy *= -0.38;
          b.vx *= 0.7;
        }
      }
    },
    draw(c, coins) {
      for (const b of pool) {
        if (!b.on || (b.kind === COIN) !== coins) continue;
        const k = b.age / b.life;
        const fade = Math.min(1, (1 - k) * 2.4, b.age * 14);
        const s = b.size;
        if (b.kind === SPARK) {
          c.globalAlpha = fade;
          c.strokeStyle = colors[b.color]!;
          c.lineWidth = s;
          c.beginPath();
          c.moveTo(b.x, b.y);
          c.lineTo(b.x - b.vx * 0.035, b.y - b.vy * 0.035);
          c.stroke();
        } else if (b.kind === CHIP) {
          const a = b.seed + b.age * b.spin;
          c.globalAlpha = Math.min(1, (1 - k) * 4);
          c.fillStyle = colors[b.color]!;
          c.beginPath();
          for (let i = 0; i < 4; i++) {
            const r = s * (0.7 + 0.5 * hash(b.seed + i));
            c.lineTo(b.x + Math.cos(a + i * 1.6) * r, b.y + Math.sin(a + i * 1.6) * r * 0.8);
          }
          c.fill();
        } else if (b.kind === COIN) {
          const flip = Math.cos(b.seed + b.age * b.spin);
          turned(c, coin, b.x, b.y, s * (0.18 + 0.82 * Math.abs(flip)), s, b.seed % 1, fade);
        } else {
          const r = b.kind === PUFF ? s * (0.6 + 1.1 * k) : s * (1 - 0.5 * k);
          put(c, dots[b.color]!, b.x, b.y, r * 2, r * 2, b.kind === PUFF ? fade * 0.5 : fade);
        }
      }
      c.globalAlpha = 1;
    },
    clear() {
      for (const b of pool) b.on = false;
    },
  };
}

/**
 * Reduced motion: a few still pictures, each fading into the next over 300 ms. The old one is kept on a
 * canvas of its own, made here, so that a scene need not know how to fade.
 */
export function createStills(s: SceneStage, draw: (moment: number) => void, stills: ReadonlyArray<readonly [from: number, moment: number]>): (t: number) => void {
  const screen = s.ctx.canvas;
  const old = plate(screen.width, screen.height, () => undefined);
  const g = old?.getContext('2d') ?? null;
  let now = -1;
  let since = -9;
  return (t) => {
    let i = 0;
    while (i + 1 < stills.length && t >= stills[i + 1]![0]) i++;
    if (i !== now) {
      if (g && old && now >= 0) {
        g.clearRect(0, 0, old.width, old.height);
        draw(stills[now]![1]);
        g.drawImage(screen, 0, 0);
        s.ctx.save();
        s.ctx.setTransform(1, 0, 0, 1, 0, 0);
        s.ctx.clearRect(0, 0, screen.width, screen.height);
        s.ctx.restore();
        since = t;
      }
      now = i;
    }
    draw(stills[i]![1]);
    const k = seg(t, since, since + 0.3);
    if (k < 1 && old) {
      s.ctx.save();
      s.ctx.setTransform(1, 0, 0, 1, 0, 0);
      s.ctx.globalAlpha = 1 - k;
      s.ctx.drawImage(old, 0, 0);
      s.ctx.restore();
    }
  };
}

/**
 * The bar to the next star, in the floor before the plinth: a notch for every copy, and the star at its end
 * that lights when it is full. `k` is how far this copy has filled its own notch.
 */
export function starBar(s: CopyStage, k: number, alpha: number, color: string): void {
  if (!s.stars || alpha <= 0) return;
  const { ctx: c, u } = s;
  const { from, to } = s.stars;
  const w = 156 * u;
  const h = 11 * u;
  const x = s.x - w / 2 - 8 * u;
  // on a low, wide screen the plinth stands on the lower edge: there the bar goes over the skin
  const y = s.ground + 66 * u < s.h ? s.ground + 47 * u : s.home.y - s.home.size * 0.5 - 20 * u;
  const now = from + (to - from) * k;
  c.save();
  c.globalAlpha = Math.min(1, alpha);
  const pill = (grow: number, len: number, fill: string | CanvasGradient): void => {
    c.fillStyle = fill;
    c.beginPath();
    c.roundRect(x - grow, y - h / 2 - grow, len + grow * 2, h + grow * 2, h / 2 + grow);
    c.fill();
  };
  const brass = c.createLinearGradient(0, y - h, 0, y + h);
  brass.addColorStop(0.1, '#fff0b4');
  brass.addColorStop(0.45, '#e0a02c');
  brass.addColorStop(0.9, '#8a5512');
  pill(5 * u, w, '#2a130c');
  pill(3.4 * u, w, brass);
  pill(1 * u, w, '#2a130c');
  pill(0, w, '#4a2412');
  if (now > 0.01) {
    c.save();
    c.beginPath();
    c.roundRect(x, y - h / 2, w, h, h / 2);
    c.clip();
    c.fillStyle = color;
    c.fillRect(x, y - h / 2, w * now, h);
    c.fillStyle = 'rgba(255,255,255,.5)';
    c.fillRect(x, y - h * 0.36, w * now, h * 0.22);
    c.fillStyle = 'rgba(30,8,0,.22)';
    c.fillRect(x, y + h * 0.2, w * now, h * 0.3);
    c.restore();
  }
  const steps = to > from ? Math.round(1 / (to - from)) : 1;
  if (steps <= 12) {
    c.fillStyle = '#2a130c';
    for (let i = 1; i < steps; i++) c.fillRect(x + (w * i) / steps - 0.9 * u, y - h / 2, 1.8 * u, h);
  }
  // the star it fills
  const full = now >= 0.995;
  const r = (full ? 15 + 5 * Math.sin(Math.PI * clamp((k - 0.9) / 0.1, 0, 1)) : 14) * u;
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const q = i % 2 ? r * 0.5 : r;
    c.lineTo(x + w + 8 * u + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  c.closePath();
  c.lineJoin = 'round';
  c.lineWidth = 5 * u;
  c.strokeStyle = '#2a130c';
  c.stroke();
  c.lineWidth = 2 * u;
  c.strokeStyle = full ? '#fff0b4' : '#b47718';
  c.stroke();
  c.fillStyle = full ? '#ffd23f' : '#5c2f17';
  c.fill();
  c.restore();
}

export { clamp, hash, TAU };
export type { Ctx };
