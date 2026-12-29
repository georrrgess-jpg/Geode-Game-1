/**
 * The GEODE CRACK logo: two words rendered in 3D (art/intro.py) on one shared canvas, so
 * they can rise one after the other and then sit as a single piece under a sweep of light.
 */
import { sprite } from '../render/sprites';
import { displayFont, INK } from '../shared/theme';
import { canvasOf, clamp, easeOut, easeOutBack, glow, hash, lightSprite, twinkle, type Ctx } from './scene';

/** Height over width of the rendered picture, and where the middle of the letters sits in it. */
const ASPECT = 600 / 960;
const MIDDLE = 0.535;

export interface Logo {
  w: number;
  /**
   * Draw with the letters centred on (x, y). `shine` 0..1 sweeps a band of golden light across;
   * `crystals` is the clock by which the crystals round the words flash in turn (below 0: they rest).
   */
  draw(ctx: Ctx, x: number, y: number, shine: number, time: number, crystals?: number): void;
  /** Draw mid-entrance, k 0..1, the words climbing out of (fromX, fromY). */
  drawRising(ctx: Ctx, k: number, x: number, y: number, fromX: number, fromY: number): void;
}

/** The crystals that burst from behind the words, clockwise from the top left: across, down, colour. */
const CRYSTALS: ReadonlyArray<readonly [number, number, string]> = [
  [0.045, 0.31, '120,255,240'], [0.12, 0.29, '255,232,120'], [0.88, 0.27, '120,255,240'], [0.955, 0.3, '255,196,90'],
  [0.935, 0.43, '225,255,250'], [0.965, 0.69, '255,214,100'], [0.985, 0.79, '255,110,190'], [0.885, 0.93, '255,200,110'],
  [0.11, 0.93, '255,130,200'], [0.03, 0.8, '255,176,80'], [0.02, 0.69, '255,90,180'],
];
/** Seconds between one crystal's flash and the next. */
const TURN = 0.34;

let bandArt: HTMLCanvasElement | null = null;
/** The sweep's band of light, slanted and soft at both sides: painted once. */
function band(): HTMLCanvasElement {
  if (bandArt) return bandArt;
  bandArt = canvasOf(256, 64);
  const g = bandArt.getContext('2d')!;
  const l = g.createLinearGradient(0, 0, 256, 0);
  l.addColorStop(0, 'rgba(255,190,60,0)');
  l.addColorStop(0.32, 'rgba(255,206,92,0.34)');
  l.addColorStop(0.5, 'rgba(255,250,222,0.8)');
  l.addColorStop(0.62, 'rgba(255,214,110,0.42)');
  l.addColorStop(1, 'rgba(255,176,50,0)');
  g.fillStyle = l;
  g.fillRect(0, 0, 256, 64);
  return bandArt;
}

/** Stand-in lettering for the moment before the render has decoded (or if it never does). */
function plain(word: string, width: number, color: string, y: number): HTMLCanvasElement {
  const c = canvasOf(width, width * ASPECT);
  const g = c.getContext('2d')!;
  const size = width * 0.23;
  g.font = displayFont(size);
  g.textAlign = 'center';
  g.lineJoin = 'round';
  g.lineWidth = size * 0.18;
  g.strokeStyle = INK;
  g.strokeText(word, width / 2, width * y);
  g.fillStyle = color;
  g.fillText(word, width / 2, width * y);
  return c;
}

export function buildLogo(width: number, dpr: number): Logo {
  band();
  for (const rgb of ['255,255,255', '255,232,150', '255,190,90', '255,248,226', '255,226,170', ...CRYSTALS.map((c) => c[2])]) lightSprite(rgb); // none is left to be painted in the film
  const W = Math.max(120, Math.round(width));
  const H = W * ASPECT;
  const px = Math.min(960, Math.round(W * dpr));
  const py = Math.round(px * ASPECT);
  const layer = (name: string, word: string, color: string, y: number): HTMLCanvasElement => {
    const img = sprite(name);
    if (!img) return plain(word, px, color, y);
    const c = canvasOf(px, py);
    const g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, px, py);
    return c;
  };
  const top = layer('intro/title_logo-a', 'GEODE', '#8FE8FF', 0.29);
  const bottom = layer('intro/title_logo-b', 'CRACK', '#FFC53A', 0.53);
  const whole = canvasOf(px, py);
  const wg = whole.getContext('2d')!;
  wg.drawImage(top, 0, 0);
  wg.drawImage(bottom, 0, 0);
  const sheen = canvasOf(px, py);
  const sg = sheen.getContext('2d')!;

  return {
    w: W,
    draw(ctx, x, y, shine, time, crystals = -1) {
      const left = x - W / 2;
      const ty = y - H * MIDDLE;
      ctx.drawImage(whole, left, ty, W, H);
      if (shine > 0 && shine < 1) {
        // the band first, then only what of it falls on the letters
        sg.setTransform(1, 0, 0, 1, 0, 0);
        sg.globalCompositeOperation = 'source-over';
        sg.clearRect(0, 0, px, py);
        const wide = px * 0.34;
        sg.setTransform(1, 0, -0.32, 1, py * 0.16, 0);
        sg.drawImage(band(), -wide + shine * (px + wide), 0, wide, py);
        sg.setTransform(1, 0, 0, 1, 0, 0);
        sg.globalCompositeOperation = 'destination-in';
        sg.drawImage(whole, 0, 0);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(sheen, left, ty, W, H);
        ctx.restore();
      }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      if (crystals >= 0) {
        // a flash runs round the crystals, each one fading as its neighbours light up
        for (let i = 0; i < 4; i++) {
          const n = Math.floor(crystals / TURN) - i;
          if (n < 0) break;
          const k = (crystals / TURN - n) / 4;
          const a = Math.sin(easeOut(k) * Math.PI);
          const [cx, cy, rgb] = CRYSTALS[n % CRYSTALS.length]!;
          glow(ctx, left + cx * W, ty + cy * H, W * 0.085 * (0.5 + a * 0.5), rgb, 0.9 * a);
          twinkle(ctx, left + cx * W, ty + cy * H, W * 0.07 * a, '#FFFFFF', a);
        }
      }
      // sparks fly up where the band of light has just passed
      if (shine > 0 && shine < 1) {
        for (let i = 0; i < 7; i++) {
          const born = 0.1 + i * 0.115;
          const age = (shine - born) / 0.26;
          if (age <= 0 || age >= 1) continue;
          const a = Math.sin(age * Math.PI);
          const sx = left + W * (0.1 + i * 0.13);
          const sy = ty + H * (i % 2 ? 0.55 : 0.26) - age * W * 0.05;
          glow(ctx, sx, sy, W * 0.06 * a, '255,232,150', 0.8 * a);
          twinkle(ctx, sx, sy, W * 0.075 * a, '#FFFFFF', a);
        }
      }
      // Stray glints that catch on the letters' edges.
      for (let i = 0; i < 3; i++) {
        const at = time * 0.5 + i * 0.37;
        const a = Math.sin(clamp((at % 1) * 2.4) * Math.PI);
        const n = Math.floor(at) * 7 + i * 13;
        const gx = left + W * (0.14 + hash(n) * 0.72);
        const gy = ty + H * (hash(n + 3) < 0.5 ? 0.2 + hash(n + 5) * 0.1 : 0.53 + hash(n + 5) * 0.1);
        glow(ctx, gx, gy, W * 0.035 * a, '255,255,255', 0.7 * a);
        twinkle(ctx, gx, gy, W * 0.045 * a, '#FFFFFF', a);
      }
      ctx.restore();
    },
    drawRising(ctx, k, x, y, fromX, fromY) {
      [top, bottom].forEach((img, i) => {
        const t = clamp((k - i * 0.22) / 0.72);
        if (t <= 0) return;
        const e = easeOutBack(t, 1.25);
        const climb = easeOut(t);
        const s = 0.16 + 0.84 * e;
        const cx = fromX + (x - fromX) * climb;
        const cy = fromY + (y - fromY) * e;
        ctx.save();
        ctx.translate(cx, cy);
        // each word swings upright out of the light as it climbs
        ctx.scale(s, s * (0.35 + 0.65 * climb));
        ctx.globalAlpha *= clamp(t * 3.4);
        ctx.drawImage(img, -W / 2, -H * MIDDLE, W, H);
        ctx.restore();
      });
    },
  };
}
