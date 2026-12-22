/**
 * The opening's set: the screen layout that canvas and DOM share, a small film camera over
 * layered 3D-rendered planes, and the lights, dust and lens effects drawn between them.
 */
import { sprite } from '../render/sprites';

export type Ctx = CanvasRenderingContext2D;

export const TAU = Math.PI * 2;
export const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Progress of t through [a, b], clamped to 0..1. */
export const span = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
export const easeOut = (t: number): number => 1 - (1 - t) ** 3;
export const easeIn = (t: number): number => t * t * t;
export const easeInOut = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const easeSine = (t: number): number => 0.5 - Math.cos(Math.PI * t) / 2;
export const easeOutBack = (t: number, s = 1.7): number => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2;
/** Stable pseudo-random in [0, 1) for a given n. */
export const hash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

// ---------- Layout ----------

export interface TitleLayout {
  w: number;
  h: number;
  landscape: boolean;
  /** Centre of the logo's letters; `w` is the width of its picture. */
  logo: { x: number; y: number; w: number };
  /** The split geode on the title menu. `r` is the radius of the whole rock. */
  hero: { x: number; y: number; r: number };
  /** The floor line under the hero. */
  ledgeY: number;
  play: { x: number; y: number; w: number; h: number };
  line: { x: number; y: number; w: number };
  toggles: { x: number; y: number };
  /** Where the cinematic plays out: the whole geode. */
  stage: { x: number; y: number; r: number };
  /** Height of each cinema bar. */
  bar: number;
}

export function computeTitleLayout(w: number, h: number): TitleLayout {
  const landscape = w > h * 1.1;
  const stage = { x: w / 2, y: h * (landscape ? 0.57 : 0.535), r: Math.min(w * 0.31, h * (landscape ? 0.225 : 0.18), 170) };
  const bar = Math.round(h * (landscape ? 0.1 : 0.105));
  if (landscape) {
    const cx = w * 0.29;
    const lw = Math.min(w * 0.52, h * 0.86, 600);
    const ph = clamp(h * 0.155, 54, 76);
    const playY = h * 0.66;
    const r = Math.min(h * 0.21, w * 0.12, 150);
    const hero = { x: w * 0.73, y: h * 0.8 - r * 0.85, r };
    return {
      w, h, landscape, stage, bar,
      logo: { x: cx, y: Math.max(lw * 0.25 + 8, h * 0.275), w: lw },
      hero,
      ledgeY: h * 0.8,
      play: { x: cx, y: playY, w: Math.min(w * 0.36, 300), h: ph },
      line: { x: cx, y: playY + ph / 2 + Math.max(27, h * 0.045), w: w * 0.5 },
      toggles: { x: cx, y: h - Math.max(28, h * 0.06) },
    };
  }
  const lw = Math.min(w * 0.99, 520, h * 0.55);
  const ph = clamp(h * 0.094, 56, 80);
  const togglesY = h - Math.max(34, h * 0.056);
  const lineY = togglesY - Math.max(48, h * 0.064);
  const playY = lineY - Math.max(30, h * 0.03) - ph / 2;
  const logoY = Math.max(lw * 0.25 + h * 0.045, h * 0.185);
  const ledgeY = playY - ph / 2 - Math.max(24, h * 0.052);
  const space = ledgeY - (logoY + lw * 0.24);
  const r = clamp(Math.min(w * 0.235, space * 0.32), 40, 140);
  const hero = { x: w * 0.5, y: ledgeY - r * 0.82, r };
  return {
    w, h, landscape, stage, bar,
    logo: { x: w / 2, y: logoY, w: lw },
    hero,
    ledgeY,
    play: { x: w / 2, y: playY, w: Math.min(w * 0.72, 320), h: ph },
    line: { x: w / 2, y: lineY, w: w - 24 },
    toggles: { x: w / 2, y: togglesY },
  };
}

// ---------- Camera ----------

export interface Cam {
  zoom: number;
  /** Where the camera has strayed from rest, in screen pixels at depth 1. */
  x: number;
  y: number;
  roll: number;
  shakeX: number;
  shakeY: number;
}

/**
 * Draw one plane as the camera sees it: nearer planes (larger depth) grow and slide faster,
 * which is what gives the push-in its sense of space. (fx, fy) is the point pushed towards.
 */
export function plane(ctx: Ctx, cam: Cam, depth: number, fx: number, fy: number, draw: () => void): void {
  const s = Math.max(0.5, 1 + (cam.zoom - 1) * depth);
  ctx.save();
  ctx.translate(fx + cam.shakeX * depth, fy + cam.shakeY * depth);
  if (cam.roll) ctx.rotate(cam.roll * Math.min(1, depth));
  ctx.scale(s, s);
  ctx.translate(-fx - cam.x * depth, -fy - cam.y * depth);
  draw();
  ctx.restore();
}

// ---------- Rendered art ----------

export function canvasOf(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

const variants = new Map<string, HTMLCanvasElement>();

/** Let go of the shaded and blurred copies once the title is gone. */
export const releaseVariants = (): void => variants.clear();

/** A sprite sunk into shadow (its shape kept), for crossfading from unlit to lit. */
export function shaded(name: string): HTMLCanvasElement | null {
  const key = `dark:${name}`;
  let c = variants.get(key);
  if (!c) {
    const img = sprite(name);
    if (!img) return null;
    c = canvasOf(img.naturalWidth / 2, img.naturalHeight / 2);
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0, c.width, c.height);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(12,4,40,0.86)';
    g.fillRect(0, 0, c.width, c.height);
    variants.set(key, c);
  }
  return c;
}

/**
 * An out-of-focus copy, for rack focus. Halving and doubling in steps gives a smooth blur
 * everywhere (canvas filters are missing on some phones).
 */
export function blurred(name: string): HTMLCanvasElement | null {
  const key = `blur:${name}`;
  let c = variants.get(key);
  if (!c) {
    const img = sprite(name);
    if (!img) return null;
    const step = (src: CanvasImageSource, w: number, h: number): HTMLCanvasElement => {
      const next = canvasOf(w, h);
      const g = next.getContext('2d')!;
      g.imageSmoothingQuality = 'high';
      g.drawImage(src, 0, 0, next.width, next.height);
      return next;
    };
    const W = img.naturalWidth;
    const H = img.naturalHeight;
    let out = step(img, W / 3, H / 3);
    for (const k of [6, 12, 20, 12, 7, 4]) out = step(out, W / k, H / k);
    c = out;
    variants.set(key, c);
  }
  return c;
}

/** A rendered sprite centred on (x, y), `w` wide, turned and mirrored as asked. */
export function put(
  ctx: Ctx, img: CanvasImageSource | null, x: number, y: number, w: number, h: number = w,
  rot = 0, flip = false, alpha = 1,
): void {
  if (!img || w < 1 || alpha <= 0.004) return;
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  if (flip) ctx.scale(-1, 1);
  ctx.globalAlpha *= clamp(alpha);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();
}

// ---------- Light ----------

const lights = new Map<string, HTMLCanvasElement>();

/** A gradient painted once; stretching it is far cheaper than building one per frame. */
function lightSprite(rgb: string): HTMLCanvasElement {
  let c = lights.get(rgb);
  if (!c) {
    c = canvasOf(96, 96);
    const g2 = c.getContext('2d')!;
    const g = g2.createRadialGradient(48, 48, 0, 48, 48, 48);
    g.addColorStop(0, `rgba(${rgb},1)`);
    g.addColorStop(0.45, `rgba(${rgb},0.4)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    g2.fillStyle = g;
    g2.fillRect(0, 0, 96, 96);
    lights.set(rgb, c);
  }
  return c;
}

/** Soft additive light (set the 'lighter' composite for real addition). `sy` squashes it. */
export function glow(ctx: Ctx, x: number, y: number, r: number, rgb: string, alpha: number, sy = 1): void {
  if (alpha <= 0.004 || r <= 0.5) return;
  const before = ctx.globalAlpha;
  ctx.globalAlpha = before * clamp(alpha);
  ctx.drawImage(lightSprite(rgb), x - r, y - r * sy, r * 2, r * 2 * sy);
  ctx.globalAlpha = before;
}

export function twinkle(ctx: Ctx, x: number, y: number, r: number, color: string, alpha = 1): void {
  if (alpha <= 0.01 || r <= 0.3) return;
  ctx.save();
  ctx.globalAlpha *= clamp(alpha);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * 0.11, y - r * 0.11, x + r, y);
  ctx.quadraticCurveTo(x + r * 0.11, y + r * 0.11, x, y + r);
  ctx.quadraticCurveTo(x - r * 0.11, y + r * 0.11, x - r, y);
  ctx.quadraticCurveTo(x - r * 0.11, y - r * 0.11, x, y - r);
  ctx.fill();
  ctx.restore();
}

const sunbursts = new Map<string, HTMLCanvasElement>();

/** Slow sunburst of light. */
export function drawRays(
  ctx: Ctx, x: number, y: number, r: number, time: number, alpha: number, rgb = '255,206,130', n = 14,
): void {
  if (alpha <= 0.005 || r < 2) return;
  const key = `${rgb}:${n}`;
  let art = sunbursts.get(key);
  if (!art) {
    art = canvasOf(512, 512);
    const c = art.getContext('2d')!;
    c.translate(256, 256);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 256);
    g.addColorStop(0, `rgba(${rgb},1)`);
    g.addColorStop(0.45, `rgba(${rgb},0.34)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g;
    // three passes of different widths give each shaft a soft edge
    for (const spread of [1, 0.62, 0.3]) {
      c.globalAlpha = 0.45;
      c.beginPath();
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + hash(i + 31) * 0.2;
        const half = (TAU / n) * (0.14 + hash(i + 2) * 0.26) * spread;
        const len = 256 * (0.66 + hash(i + 8) * 0.34);
        c.moveTo(0, 0);
        c.lineTo(Math.cos(a - half) * len, Math.sin(a - half) * len);
        c.lineTo(Math.cos(a + half) * len, Math.sin(a + half) * len);
        c.closePath();
      }
      c.fill();
    }
    sunbursts.set(key, art);
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= clamp(alpha);
  ctx.translate(x, y);
  ctx.rotate(time * 0.11);
  ctx.drawImage(art, -r, -r, r * 2, r * 2);
  ctx.restore();
}

let shaftArt: HTMLCanvasElement | null = null;

/** A column of light: narrow at the top (x, top), `width` wide where it lands. */
export function shaft(ctx: Ctx, x: number, top: number, bottom: number, width: number, alpha: number, flip = false): void {
  if (alpha <= 0.005 || bottom - top < 2) return;
  if (!shaftArt) {
    shaftArt = canvasOf(128, 256);
    const c = shaftArt.getContext('2d')!;
    for (let i = 0; i < 14; i++) {
      const k = 1 - i / 14;
      c.fillStyle = 'rgba(255,236,205,0.075)';
      c.beginPath();
      c.moveTo(64 - 22 * k, 0);
      c.lineTo(64 + 22 * k, 0);
      c.lineTo(64 + 64 * k, 256);
      c.lineTo(64 - 64 * k, 256);
      c.fill();
    }
    c.globalCompositeOperation = 'destination-in';
    const fade = c.createLinearGradient(0, 0, 0, 256);
    fade.addColorStop(0, 'rgba(0,0,0,0)');
    fade.addColorStop(0.35, 'rgba(0,0,0,1)');
    fade.addColorStop(0.8, 'rgba(0,0,0,0.8)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = fade;
    c.fillRect(0, 0, 128, 256);
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= clamp(alpha);
  ctx.translate(x, flip ? bottom : top);
  if (flip) ctx.scale(1, -1);
  ctx.drawImage(shaftArt, -width / 2, 0, width, bottom - top);
  ctx.restore();
}

/** Dust hanging in the air at one depth: nearer motes are larger, softer and quicker. */
export function drawDust(ctx: Ctx, w: number, h: number, time: number, energy: number, count: number, near: boolean): void {
  if (energy <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const seed = near ? 400 : 0;
  for (let i = 0; i < count; i++) {
    const depth = 0.35 + hash(i + seed + 1) * 0.65;
    const x = hash(i + seed + 11) * w + Math.sin(time * (0.2 + depth * 0.3) + i) * (near ? 30 : 14) * depth;
    const y = ((((hash(i + seed + 23) * h - time * (near ? 16 : 5) * depth) % h) + h) % h);
    const a = energy * depth * (0.55 + 0.45 * Math.sin(time * (0.7 + hash(i + seed)) + i * 2.4));
    if (a <= 0.02) continue;
    const warm = i % 3 === 0;
    if (near) glow(ctx, x, y, 5 + depth * 9, warm ? '255,206,140' : '176,150,255', a * 0.45);
    else {
      glow(ctx, x, y, 2 + depth * 3.4, warm ? '255,214,150' : '196,182,255', a);
      if (i % 11 === 0) twinkle(ctx, x, y, 3 + depth * 6, warm ? '#FFE6B0' : '#E2D6FF', a * 0.9);
    }
  }
  ctx.restore();
}
