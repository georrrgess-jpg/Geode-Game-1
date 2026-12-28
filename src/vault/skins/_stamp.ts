/** Loose parts drawn inside a burst, and the six crystals an Epic grows at a Perfect. Not a skin: the name starts with _. */
import { clamp, fleck, hash, pic, scatter, type Ctx, type SkinMeta } from './_kit';

/** A loose part (modelled about its own centre) at (x, y) of a burst; `s` in pixels per design unit. */
export function stamp(c: Ctx, id: string, meta: SkinMeta, part: string, x: number, y: number, angle: number, sx: number, sy = sx, alpha = 1): void {
  const img = pic(id, part);
  const b = meta.parts[part];
  if (!img || !b || !(alpha > 0.01)) return;
  c.save();
  c.globalAlpha *= Math.min(1, alpha);
  c.translate(x, y);
  c.rotate(angle);
  c.scale(sx, sy);
  c.drawImage(img, b[0], b[1], b[2], b[3]);
  c.restore();
}

const GROWN = 0.16;
const BREAKS = 0.4;

/** Six small crystals shoot up round the blow, stand for a moment and shatter 400 ms after it. */
export function sprout(c: Ctx, id: string, meta: SkinMeta, part: string, age: number, u: number, size: number, colors: readonly string[], seed: number): void {
  const b = meta.parts[part];
  if (!b) return;
  if (age < BREAKS) {
    const g = clamp(age / GROWN, 0, 1);
    const up = 1 - (1 - g) ** 3 + 0.12 * Math.sin(g * Math.PI);
    for (let i = 0; i < 6; i++) {
      const a = (i - 2.5) * 0.48;
      const tall = b[3] * size * u * (0.8 + 0.35 * hash(seed + i)) * up;
      const from = u * (26 + 8 * (i % 2)) + tall * 0.42;
      const s = (tall / b[3]) || 0;
      stamp(c, id, meta, part, Math.sin(a) * from * 1.25, u * 12 - Math.cos(a) * from, a, s * 1.05, s);
    }
  } else {
    // two pieces a crystal, each starting where its crystal stood: a burst may hold 24 sprites in all
    scatter(0, 0, age - BREAKS, 0.6, 12, 190 * u, 560 * u, seed, (x, y, k, i) => {
      const a = ((i % 6) - 2.5) * 0.48;
      const from = u * (34 + 26 * Math.floor(i / 6));
      fleck(c, 'shard', x * 0.7 + Math.sin(a) * from * 1.25, y + u * 12 - Math.cos(a) * from, u * 8 * (0.35 + 0.65 * k), colors[i % colors.length]!, k, i);
    });
  }
}
