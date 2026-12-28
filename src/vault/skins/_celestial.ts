/** What the Celestials share: starlight that is blue-white and never pink, and a constellation that flashes at a Perfect. */
import { additive, clamp, mood, soft, twinkle, type Ctx, type Paint } from './_kit';

type Stars = readonly (readonly [number, number])[];

/** Seconds since the last Perfect; in a menu it shows one every few seconds. */
export function sincePerfect(p: Paint): number {
  if (p.still) return 99;
  if (p.menu) return p.t % 5.4;
  return mood.fine ? mood.since : 99;
}

/** The skin's constellation, drawn star by star round (x, y) and gone in a second. */
export function constellation(c: Ctx, stars: Stars, x: number, y: number, size: number, since: number): void {
  if (since > 1.1) return;
  const drawn = clamp(since / 0.32, 0, 1) * (stars.length - 1);
  const k = clamp((1.1 - since) / 0.5, 0, 1);
  const base = c.globalAlpha;
  const px = (i: number): number => x + (stars[i]![0] - 0.5) * size;
  const py = (i: number): number => y + (stars[i]![1] - 0.5) * size;
  additive(c, () => {
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (const [w, a, color] of [[4.5, 0.28, '#7fe6ff'], [1.3, 0.9, '#ffffff']] as const) {
      c.strokeStyle = color;
      c.lineWidth = w;
      c.globalAlpha = base * k * a;
      c.beginPath();
      c.moveTo(px(0), py(0));
      for (let i = 1; i <= drawn; i++) c.lineTo(px(i), py(i));
      c.stroke();
    }
    c.globalAlpha = base;
    for (let i = 0; i <= drawn; i++) soft(c, px(i), py(i), i % 3 ? 4 : 6.5, '#dff6ff', k);
  });
  twinkle(c, px(Math.floor(drawn)), py(Math.floor(drawn)), 8 * k, '#7fe6ff', k);
}
