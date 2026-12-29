/**
 * The Celestial's arrival, painted on the show canvas: a galaxy floods the screen, three jewelled
 * gyroscope rings close in and spin up, crystals spiral down out of the dark, and the hammer's shape
 * gathers in white light at the heart of it. Everything is baked once, then only moved.
 */
import { PRISM } from './fx';
import { sprite } from '../render/sprites';
import { load, skinPic } from './uiArt';

type Ctx = CanvasRenderingContext2D;

const GEMS = ['dawn-star', 'solar-crown', 'violet-geode', 'oasis-heart', 'sun-topaz', 'emerald-spire', 'dusk-sovereign', 'dew-prism'];

/** What the sequence draws, by name, for decoding ahead of time. */
export const cosmosAssets = (): string[] => GEMS.map((id) => `crystal/${id}`);

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const easeOut = (k: number): number => 1 - Math.pow(1 - k, 3);
const easeBack = (k: number): number => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);

function canvas(size: number, paint: (ctx: Ctx) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) paint(ctx);
  return c;
}

/** A fixed scatter, so the sky is the same sky every time. */
function scatter(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
}

let sky: HTMLCanvasElement | null = null;

/** A galaxy: deep night, clouds of violet, rose, gold and teal wound in two arms, and stars. */
export function galaxy(): HTMLCanvasElement {
  sky ??= canvas(640, (ctx) => {
    const rnd = scatter(77);
    const c = 320;
    const base = ctx.createRadialGradient(c, c, 0, c, c, 450);
    base.addColorStop(0, '#5a3fb0');
    base.addColorStop(0.4, '#241a66');
    base.addColorStop(1, '#0a0828');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 640, 640);
    ctx.globalCompositeOperation = 'lighter';
    const cloud = (x: number, y: number, r: number, rgb: string, a: number): void => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${rgb},${a})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    const colours = ['255,176,92', '150,96,255', '90,190,255', '255,110,190', '110,240,230'];
    for (let arm = 0; arm < 2; arm++) {
      for (let i = 0; i < 46; i++) {
        const t = i / 46;
        const a = arm * Math.PI + t * 7.2 + (rnd() - 0.5) * 0.5;
        const r = 30 + t * 320;
        cloud(c + Math.cos(a) * r, c + Math.sin(a) * r, 34 + rnd() * 60, colours[(i + arm * 2) % colours.length]!, 0.2 * (1 - t * 0.55));
        for (let s = 0; s < 7; s++) {
          ctx.fillStyle = `rgba(255,255,255,${0.35 + rnd() * 0.65})`;
          ctx.fillRect(c + Math.cos(a) * r + (rnd() - 0.5) * 70, c + Math.sin(a) * r + (rnd() - 0.5) * 70, 1.5 + rnd(), 1.5 + rnd());
        }
      }
    }
    for (let i = 0; i < 260; i++) {
      const s = rnd() < 0.08 ? 3 : 1.4;
      ctx.fillStyle = `rgba(255,255,255,${0.25 + rnd() * 0.75})`;
      ctx.fillRect(rnd() * 640, rnd() * 640, s, s);
    }
    cloud(c, c, 150, '255,240,206', 0.26);
  });
  return sky;
}

export interface Shape {
  /** The skin filled with white light. */
  white: HTMLCanvasElement;
  /** The same shape ringed in every colour. */
  rim: HTMLCanvasElement;
}

/** The outline of a skin, baked from its still picture (which must be decoded). */
export function silhouette(id: string, color?: string, body = '#fffdf4'): Shape {
  const pic = load(skinPic(id));
  const fill = (ctx: Ctx, size: number, style: string, dx = 0, dy = 0): void => {
    const tint = canvas(size, (t) => {
      if (pic.complete && pic.naturalWidth) t.drawImage(pic, size * 0.08 + dx, size * 0.08 + dy, size * 0.84, size * 0.84);
      t.globalCompositeOperation = 'source-in';
      t.fillStyle = style;
      t.fillRect(0, 0, size, size);
    });
    ctx.drawImage(tint, 0, 0);
  };
  return {
    white: canvas(384, (ctx) => fill(ctx, 384, body)),
    rim: canvas(384, (ctx) => {
      // a night-dark edge outside the colour, so the shape reads against any light
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        fill(ctx, 384, '#06232f', Math.cos(a) * 6.5, Math.sin(a) * 6.5);
      }
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        fill(ctx, 384, color ?? PRISM[(i / 2) | 0]!, Math.cos(a) * 3.5, Math.sin(a) * 3.5);
      }
    }),
  };
}

export interface CosmosFrame {
  w: number;
  h: number;
  x: number;
  y: number;
  /** The size everything at the centre is measured by. */
  base: number;
  time: number;
  /** Progress of the arrival, 0 to 1. */
  k: number;
  /** 0 while arriving; 1 once the hammer is out and the sky stays on as its backdrop. */
  after: number;
  /** How much of the sky is left: it draws back when the hall is to be seen. */
  sky?: number;
}

export interface Cosmos {
  paint(ctx: Ctx, frame: CosmosFrame, dt: number, spark: (x: number, y: number, color: string) => void): void;
}

export function createCosmos(skinId: string): Cosmos {
  galaxy(); // painted ahead, so the arrival's first frame does not wait for it
  const ring = sprite('vault/orrery');
  const gems = GEMS.map((id) => sprite(`crystal/${id}`));
  const shape = silhouette(skinId);
  let owed = 0;

  return {
    paint(ctx, f, dt, spark) {
      const { w, h, x, y, base, time, k, after } = f;
      // the sky
      const side = Math.hypot(w, h) * 1.04;
      const zoom = after ? 1 : 1.5 - 0.5 * easeOut(clamp01(k * 1.6));
      ctx.save();
      ctx.globalAlpha = (after ? 1 : clamp01(k * 7)) * (f.sky ?? 1);
      ctx.translate(w / 2, h / 2);
      ctx.rotate(time * 0.06 + (after ? 0 : k * k * 1.6));
      if (ctx.globalAlpha > 0) ctx.drawImage(galaxy(), (-side * zoom) / 2, (-side * zoom) / 2, side * zoom, side * zoom);
      ctx.restore();

      // the gyroscope: in from beyond the screen, spinning ever faster
      const form = easeOut(clamp01(k / 0.55));
      if (ring) {
        for (let i = 0; i < 3; i++) {
          const r = base * [1.04, 0.86, 1.22][i]! * (after ? 1 : 1 + 2.4 * (1 - form));
          const spin = time * (0.5 + i * 0.3) + (after ? 0 : k * k * 11 * (i % 2 ? -1 : 1));
          const tilt = 0.24 + 0.7 * Math.abs(Math.cos(time * (0.55 + i * 0.17) + i * 2.1 + (after ? 0 : k * 5)));
          ctx.save();
          ctx.globalAlpha = after ? 0.8 : clamp01(k * 4 - i * 0.3);
          ctx.translate(x, y);
          ctx.rotate((i * Math.PI) / 3 + time * 0.14);
          ctx.scale(1, tilt);
          ctx.rotate(spin);
          ctx.drawImage(ring, -r, -r, r * 2, r * 2);
          ctx.restore();
        }
      }
      if (after) return;

      // crystals spiral down into the heart
      // sparks by the second, so a fast screen gets no more of them than a slow one
      owed += dt * 42;
      const shed = Math.floor(owed);
      owed -= shed;
      // from just outside the rings: one alone in the lower sky would look lost
      const reach = base * 1.25;
      gems.forEach((gem, i) => {
        const fall = clamp01((k - 0.06 - (i % 4) * 0.03) / 0.78);
        if (fall <= 0 || fall >= 1 || !gem) return;
        const a = (i / gems.length) * Math.PI * 2 + fall * fall * 8 + time * 0.5;
        const radius = reach * Math.pow(1 - fall, 1.25) + base * 0.12;
        const size = base * (0.2 + 0.22 * (1 - fall));
        const gx = x + Math.cos(a) * radius;
        const gy = y + Math.sin(a) * radius;
        ctx.globalAlpha = clamp01(fall * 6) * clamp01((1 - fall) * 7);
        ctx.drawImage(gem, gx - size / 2, gy - size / 2, size, size);
        ctx.globalAlpha = 1;
        if (i < shed || (shed && (i + Math.floor(time * 9)) % gems.length < shed)) spark(gx, gy, PRISM[i % PRISM.length]!);
      });

      // the shape of the thing gathers in the light
      const shown = clamp01((k - 0.26) / 0.6);
      if (shown > 0) {
        const size = base * 1.9 * (0.4 + 0.6 * easeBack(shown));
        const shiver = k > 0.82 ? (k - 0.82) * base * 0.16 : 0;
        const sx = x - size / 2 + Math.sin(time * 61) * shiver;
        const sy = y - size / 2 + Math.cos(time * 53) * shiver;
        ctx.globalAlpha = clamp01(shown * 2.2);
        ctx.drawImage(shape.rim, sx, sy, size, size);
        ctx.globalAlpha = clamp01(shown * 1.6 - 0.25);
        ctx.drawImage(shape.white, sx, sy, size, size);
        ctx.globalAlpha = 1;
      }
    },
  };
}
