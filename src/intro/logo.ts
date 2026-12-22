/**
 * The GEODE CRACK logo: two words rendered in 3D (art/intro.py) on one shared canvas, so
 * they can rise one after the other and then sit as a single piece under a sweep of light.
 */
import { sprite } from '../render/sprites';
import { displayFont, INK } from '../shared/theme';
import { canvasOf, clamp, easeOut, easeOutBack, glow, hash, twinkle, type Ctx } from './scene';

/** Height over width of the rendered picture, and where the middle of the letters sits in it. */
const ASPECT = 600 / 960;
const MIDDLE = 0.535;

export interface Logo {
  w: number;
  /** Draw with the letters centred on (x, y). `shine` 0..1 sweeps a band of light across. */
  draw(ctx: Ctx, x: number, y: number, shine: number, time: number): void;
  /** Draw mid-entrance, k 0..1, the words climbing out of (fromX, fromY). */
  drawRising(ctx: Ctx, k: number, x: number, y: number, fromX: number, fromY: number): void;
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
  const top = layer('intro/logo-a', 'GEODE', '#8FE8FF', 0.29);
  const bottom = layer('intro/logo-b', 'CRACK', '#FFC53A', 0.53);
  const whole = canvasOf(px, py);
  const wg = whole.getContext('2d')!;
  wg.drawImage(top, 0, 0);
  wg.drawImage(bottom, 0, 0);
  const sheen = canvasOf(px, py);
  const sg = sheen.getContext('2d')!;

  return {
    w: W,
    draw(ctx, x, y, shine, time) {
      const left = x - W / 2;
      const ty = y - H * MIDDLE;
      ctx.drawImage(whole, left, ty, W, H);
      if (shine > 0 && shine < 1) {
        sg.globalCompositeOperation = 'source-over';
        sg.clearRect(0, 0, px, py);
        sg.drawImage(whole, 0, 0);
        sg.globalCompositeOperation = 'source-in';
        const sx = px * (-0.25 + shine * 1.5);
        const g = sg.createLinearGradient(sx - px * 0.13, 0, sx + px * 0.13, py * 0.16);
        g.addColorStop(0, 'rgba(255,240,200,0)');
        g.addColorStop(0.5, 'rgba(255,255,255,0.5)');
        g.addColorStop(1, 'rgba(255,240,200,0)');
        sg.fillStyle = g;
        sg.fillRect(0, 0, px, py);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(sheen, left, ty, W, H);
        ctx.restore();
      }
      // Stray glints that catch on the letters' edges.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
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
