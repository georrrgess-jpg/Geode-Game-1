import { clamp, hash, TAU, type Ctx } from './_kit';

const GROW = 0.13;
const SHATTER = 0.4;

/** An Epic's Perfect: six small crystals shoot up round the rock and shatter after 400 ms. `colors`: dark side, lit side, edge, in turn. */
export function crystals(c: Ctx, age: number, u: number, colors: ReadonlyArray<readonly [string, string, string]>, seed: number): void {
  if (age > 0.95) return;
  const up = clamp(age / GROW, 0, 1);
  const tall = 1 + 1.9 * (up - 1) ** 3 + 0.9 * (up - 1) ** 2; // a touch over, then still
  const base = c.globalAlpha;
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * (0.04 + (i / 5) * 0.92);
    const x = Math.cos(a) * u * 104;
    const y = u * 14 + Math.sin(a) * u * 34;
    const [dark, lit, edge] = colors[i % colors.length]!;
    const h = u * (30 + 16 * hash(seed + i * 3.1)) * tall;
    const w = u * (7.5 + 2.5 * hash(seed + i));
    const lean = Math.cos(a) * 0.42;
    if (age < SHATTER) {
      if (h <= 0) continue;
      const tx = x + lean * h;
      const ty = y - h;
      const sx = x + lean * h * 0.66;
      const sy = y - h * 0.66;
      c.fillStyle = dark;
      c.beginPath();
      c.moveTo(x - w * 0.7, y);
      c.lineTo(sx - w, sy);
      c.lineTo(tx, ty);
      c.lineTo(sx + w, sy);
      c.lineTo(x + w * 0.7, y);
      c.fill();
      c.fillStyle = lit;
      c.beginPath();
      c.moveTo(x - w * 0.7, y);
      c.lineTo(sx - w, sy);
      c.lineTo(tx, ty);
      c.lineTo(sx + w * 0.15, sy);
      c.lineTo(x + w * 0.1, y);
      c.fill();
      c.strokeStyle = edge;
      c.lineWidth = Math.max(0.6, u * 1.3);
      c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(sx - w, sy);
      c.lineTo(tx, ty);
      c.lineTo(sx + w, sy);
      c.moveTo(tx, ty);
      c.lineTo(sx + w * 0.15, sy);
      c.lineTo(x + w * 0.1, y);
      c.stroke();
      continue;
    }
    const t = age - SHATTER;
    const k = 1 - t / 0.5;
    if (k <= 0) continue;
    c.globalAlpha = base * Math.min(1, k * 1.8);
    for (let j = 0; j < 2; j++) {
      const s = seed + i * 5 + j * 11;
      const px = x + lean * h * 0.5 + (hash(s) - 0.5 + (j - 0.5) * 0.8) * u * 170 * t;
      const py = y - h * (0.35 + 0.4 * j) - u * (70 + 90 * hash(s + 1)) * t + 330 * u * t * t;
      const r = w * (0.55 + 0.4 * hash(s + 2)) * (0.6 + 0.4 * k);
      const g = hash(s + 3) * TAU + t * (j ? 8 : -8);
      c.fillStyle = j ? lit : edge;
      c.beginPath();
      c.moveTo(px + Math.cos(g) * r * 1.8, py + Math.sin(g) * r * 1.8);
      c.lineTo(px + Math.cos(g + 2) * r, py + Math.sin(g + 2) * r);
      c.lineTo(px + Math.cos(g + 3.9) * r * 1.2, py + Math.sin(g + 3.9) * r * 1.2);
      c.fill();
    }
  }
  c.globalAlpha = base;
}
