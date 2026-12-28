/**
 * Shared by stormglass, snowglobe, jellybell and inkwell: how a part rings out after a blow, and the mark of an
 * Epic: at a Perfect six small crystals grow round the head and shatter 400 ms later. In a menu, where nobody
 * strikes, they come by themselves every few seconds.
 */
import { clamp, hash, mood, soft, TAU, type Ctx, type Paint } from './_kit';

/** After a blow: a swing that starts hard and dies away, `lag` radians behind. */
export const ringing = (rate: number, decay: number, lag = 0): number =>
  mood.since < 4 ? Math.exp(-mood.since * decay) * Math.sin(Math.max(0, mood.since * rate - lag)) : 0;

/** Whole turns added by a blow: starts and ends on the same angle, so nothing ever jumps. */
export const whirl = (turns: number, decay: number): number => TAU * turns * (1 - Math.exp(-mood.since * decay));

const GROWN = 0.11;
const BREAKS = 0.4;
const GONE = 0.78;

function facet(
  c: Ctx, fill: string, ax: number, ay: number, bx: number, by: number, dx: number, dy: number, ex: number, ey: number,
  fx: number, fy: number,
): void {
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(ax, ay);
  c.lineTo(bx, by);
  c.lineTo(dx, dy);
  c.lineTo(ex, ey);
  c.lineTo(fx, fy);
  c.closePath();
  c.fill();
}

/** `colors` dark, main, light; rx, ry: the ellipse they stand on about (cx, cy). */
export function crystals(p: Paint, colors: readonly [string, string, string], cx: number, cy: number, rx: number, ry: number): void {
  if (p.ghost || p.still) return;
  const age = p.menu ? (p.t + 1) % 5.5 : mood.fine ? mood.since : 99;
  if (age >= GONE) return;
  const c = p.ctx;
  const base = c.globalAlpha;
  const u = age / GROWN;
  const grow = age < GROWN ? 1 - (1 - u) ** 3 : 1 + 0.08 * Math.max(0, 1 - (age - GROWN) * 9);
  const broken = clamp((age - BREAKS) / (GONE - BREAKS), 0, 1);
  for (let i = 0; i < 6; i++) {
    const a = -TAU / 4 + ((i - 2.5) * TAU) / 7.2;
    const long = (17 + 6 * hash(i * 3.1)) * grow;
    c.save();
    c.translate(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry);
    c.rotate(a + TAU / 4);
    if (!broken) {
      const w = long * 0.24;
      soft(c, 0, -long * 0.5, long * 0.95, colors[1], 0.5);
      facet(c, colors[0], -w, 0, -w, -long * 0.68, 0, -long, w, -long * 0.68, w, 0);
      facet(c, colors[1], -w, 0, -w, -long * 0.68, 0, -long, w * 0.35, -long * 0.6, w * 0.35, 0);
      facet(c, colors[2], -w, 0, -w, -long * 0.68, 0, -long, -w * 0.4, -long * 0.6, -w * 0.4, 0);
    } else {
      // three splinters each, thrown outward
      c.globalAlpha = base * (1 - broken);
      const out = 1 - (1 - broken) ** 2;
      for (let k = 0; k < 3; k++) {
        const s = long * (0.34 - 0.07 * k);
        c.save();
        c.translate((k - 1) * (4 + 15 * out), -long * 0.5 - out * (18 + 9 * hash(i + k * 7.7)) + 16 * broken * broken);
        c.rotate((hash(i * 5.3 + k) - 0.5) * 7 * broken + k);
        facet(c, colors[(k + i) % 3]!, -s * 0.35, s * 0.4, 0, -s, s * 0.35, s * 0.4, 0, s * 0.4, 0, s * 0.4);
        c.restore();
      }
      c.globalAlpha = base;
    }
    c.restore();
  }
}
