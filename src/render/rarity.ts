/**
 * One look for each rarity, used everywhere a crystal or geode is shown: a colour, a shape that
 * can be read without colour (disc, diamond, hexagon, starburst), a rank and a word.
 */
import { RARITY_COLOR } from '../shared/theme';
import type { Rarity } from '../shared/types';

export const RARITY_RANK: Record<Rarity, number> = { COMMON: 0, RARE: 1, EPIC: 2, MYTHIC: 3 };

const DEEP: Record<Rarity, string> = { COMMON: '#5d6b86', RARE: '#0b4f9e', EPIC: '#56178f', MYTHIC: '#a04a00' };
const PALE: Record<Rarity, string> = { COMMON: '#f4f7ff', RARE: '#cdeeff', EPIC: '#f0d4ff', MYTHIC: '#fff3b0' };

/** Points of the rarity's shape around (0, 0) with radius 1; empty for the common disc. */
export function rarityOutline(rarity: Rarity): Array<[number, number]> {
  const ring = (n: number, radius: (i: number) => number, turn = -Math.PI / 2): Array<[number, number]> =>
    Array.from({ length: n }, (_, i) => {
      const a = turn + (i * Math.PI * 2) / n;
      return [Math.cos(a) * radius(i), Math.sin(a) * radius(i)];
    });
  if (rarity === 'RARE') return ring(4, () => 1.08);
  if (rarity === 'EPIC') return ring(6, () => 1);
  if (rarity === 'MYTHIC') return ring(16, (i) => (i % 2 ? 0.68 : i % 4 ? 0.95 : 1.18));
  return [];
}

/** The rarity's gem badge as inline SVG (size set by CSS through .rar-ico). */
export function rarityIcon(rarity: Rarity): string {
  const pts = rarityOutline(rarity);
  const shape = (k: number, attrs: string): string =>
    pts.length
      ? `<polygon points="${pts.map(([x, y]) => `${(x * k).toFixed(2)},${(y * k).toFixed(2)}`).join(' ')}" ${attrs}/>`
      : `<circle r="${(k * 0.9).toFixed(2)}" ${attrs}/>`;
  return (
    `<svg class="rar-ico" viewBox="-12 -12 24 24" aria-hidden="true">` +
    shape(10, `fill="${DEEP[rarity]}" stroke="#2b1a14" stroke-width="2.6" stroke-linejoin="round"`) +
    shape(7.2, `fill="${RARITY_COLOR[rarity]}"`) +
    shape(3.6, `fill="${PALE[rarity]}"`) +
    `<path d="M-4.6-2.6Q-3.4-5.6 0-6" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/></svg>`
  );
}

/** The same badge on a canvas, `r` pixels in radius. */
export function drawRarityBadge(ctx: CanvasRenderingContext2D, rarity: Rarity, x: number, y: number, r: number): void {
  const pts = rarityOutline(rarity);
  const path = (k: number): void => {
    ctx.beginPath();
    if (!pts.length) ctx.arc(x, y, r * k * 0.9, 0, Math.PI * 2);
    else {
      pts.forEach(([px, py], i) => {
        if (i) ctx.lineTo(x + px * r * k, y + py * r * k);
        else ctx.moveTo(x + px * r * k, y + py * r * k);
      });
      ctx.closePath();
    }
  };
  ctx.save();
  ctx.lineJoin = 'round';
  path(1);
  ctx.strokeStyle = '#2b1a14';
  ctx.lineWidth = r * 0.36;
  ctx.stroke();
  ctx.fillStyle = DEEP[rarity];
  ctx.fill();
  path(0.72);
  ctx.fillStyle = RARITY_COLOR[rarity];
  ctx.fill();
  path(0.36);
  ctx.fillStyle = PALE[rarity];
  ctx.fill();
  ctx.restore();
}
