/**
 * The opening's kit: easings, placing a picture, and lights, rays and dust. Every light is a small
 * canvas painted once. WARM_LIGHTS paints them all, one a frame, before the first tap: nothing is made later.
 */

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

// ---------- Pictures ----------

export function canvasOf(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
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
export function lightSprite(rgb: string): HTMLCanvasElement {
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

export const RAYS_WARM = '255,214,140';
export const RAYS_COOL = '150,255,232';
const sunbursts = new Map<string, HTMLCanvasElement>();

/** Slow sunburst of light. */
export function drawRays(
  ctx: Ctx, x: number, y: number, r: number, time: number, alpha: number, rgb = RAYS_WARM, n = 14,
): void {
  if (alpha <= 0.07 || r < 2) return;
  const art = raySprite(rgb, n);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= clamp(alpha);
  ctx.translate(x, y);
  ctx.rotate(time * 0.11);
  ctx.drawImage(art, -r, -r, r * 2, r * 2);
  ctx.restore();
}

function raySprite(rgb: string, n: number): HTMLCanvasElement {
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
  return art;
}

let shaftArt: HTMLCanvasElement | null = null;

/** A column of light: narrow at the top (x, top), `width` wide where it lands. */
export function shaft(ctx: Ctx, x: number, top: number, bottom: number, width: number, alpha: number, flip = false): void {
  if (alpha <= 0.005 || bottom - top < 2) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= clamp(alpha);
  ctx.translate(x, flip ? bottom : top);
  if (flip) ctx.scale(1, -1);
  ctx.drawImage(shaftSprite(), -width / 2, 0, width, bottom - top);
  ctx.restore();
}

function shaftSprite(): HTMLCanvasElement {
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
  return shaftArt;
}

/** Motes and fireflies at one depth: nearer ones are larger, softer and quicker. */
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
    const cool = i % 4 === 0;
    if (near) glow(ctx, x, y, 5 + depth * 9, cool ? '150,240,215' : '255,200,120', a * 0.4);
    else {
      glow(ctx, x, y, 2 + depth * 3.4, cool ? '180,250,228' : '255,214,140', a);
      if (i % 11 === 0) twinkle(ctx, x, y, 3 + depth * 6, cool ? '#D8FFF0' : '#FFE6B0', a * 0.9);
    }
  }
  ctx.restore();
}

/** Every colour of light the opening uses. */
const LIGHTS = ['255,170,60', '255,196,96', '255,226,170', '255,244,214', '110,240,215', '238,200,150', '14,4,2', '20,8,4', '180,250,228', '255,214,140', '255,200,120', '150,240,215'];

/** One small thing to paint per call, for the frames in which the title waits for its first tap. */
export const WARM_LIGHTS: ReadonlyArray<() => void> = [
  ...LIGHTS.map((rgb) => () => void lightSprite(rgb)),
  () => void raySprite(RAYS_WARM, 14),
  () => void raySprite(RAYS_COOL, 12),
  () => void shaftSprite(),
];
