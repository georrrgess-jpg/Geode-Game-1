/**
 * One look for each rarity, used everywhere a crystal or geode is shown: a colour, a shape that
 * can be read without colour (pebble, diamond, hexagon, starburst), a rank and a word.
 */
import { RARITY_COLOR } from '../shared/theme';
import type { Rarity } from '../shared/types';

export const RARITY_RANK: Record<Rarity, number> = { COMMON: 0, RARE: 1, EPIC: 2, MYTHIC: 3 };

const DEEP: Record<Rarity, string> = { COMMON: '#6B7893', RARE: '#0b4f9e', EPIC: '#56178f', MYTHIC: '#a04a00' };
const PALE: Record<Rarity, string> = { COMMON: '#f4f7ff', RARE: '#cdeeff', EPIC: '#f0d4ff', MYTHIC: '#fff3b0' };

/** Points of the rarity's shape around (0, 0) with radius 1; empty for a Common, which has no corners (PEBBLE). */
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

/** A Common's shape: a river pebble, seven uneven points joined by one round line. */
const PEBBLE: ReadonlyArray<readonly [number, number]> = [
  [-0.52, -0.54], [0.3, -0.98], [1.1, -0.44], [0.95, 0.58], [0.08, 0.66], [-0.86, 0.88], [-1.1, -0.02],
];
const PEBBLE_LIGHT = '#EEF3FC';

/** Start, then control point and end of every bend of the pebble at `k` times its size, moved by (dx, dy). */
function pebble(k: number, dx = 0, dy = 0): number[][] {
  const at = (i: number): [number, number] => {
    const p = PEBBLE[i % PEBBLE.length]!;
    return [p[0] * k + dx, p[1] * k + dy];
  };
  const mid = (i: number): [number, number] => [(at(i)[0] + at(i + 1)[0]) / 2, (at(i)[1] + at(i + 1)[1]) / 2];
  return [mid(PEBBLE.length - 1), ...PEBBLE.map((_, i) => [...at(i), ...mid(i)])];
}

/** The rarity's gem badge as inline SVG (size set by CSS through .rar-ico). */
export function rarityIcon(rarity: Rarity): string {
  if (rarity === 'COMMON') {
    const stone = (k: number, attrs: string, dx = 0, dy = 0): string => {
      const [from, ...bends] = pebble(k, dx, dy).map((b) => b.map((n) => n.toFixed(2)).join(' '));
      return `<path d="M${from}Q${bends.join('Q')}Z" ${attrs}/>`;
    };
    return (
      `<svg class="rar-ico" viewBox="-12 -12 24 24" aria-hidden="true">` +
      stone(10, `fill="${DEEP.COMMON}" stroke="#2b1a14" stroke-width="2.6"`) +
      stone(7.6, `fill="${RARITY_COLOR.COMMON}"`, -1, -1.3) +
      stone(4.2, `fill="${PEBBLE_LIGHT}"`, -2.4, -3) +
      `<ellipse cx="-3.8" cy="-3.8" rx="2.1" ry="1" transform="rotate(-28 -3.8 -3.8)" fill="#fff"/></svg>`
    );
  }
  const pts = rarityOutline(rarity);
  const shape = (k: number, attrs: string): string =>
    `<polygon points="${pts.map(([x, y]) => `${(x * k).toFixed(2)},${(y * k).toFixed(2)}`).join(' ')}" ${attrs}/>`;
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
  if (rarity === 'COMMON') return drawPebble(ctx, x, y, r);
  const pts = rarityOutline(rarity);
  const path = (k: number): void => {
    ctx.beginPath();
    for (const [px, py] of pts) ctx.lineTo(x + px * r * k, y + py * r * k);
    ctx.closePath();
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

function drawPebble(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const stone = (k: number, d: number, color: string): void => {
    const [from, ...bends] = pebble(k, d * 0.8, d);
    ctx.beginPath();
    ctx.moveTo(from![0]!, from![1]!);
    for (const [cx, cy, px, py] of bends) ctx.quadraticCurveTo(cx!, cy!, px!, py!);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, r);
  stone(1.2, 0, '#2b1a14');
  stone(1, 0, DEEP.COMMON);
  stone(0.76, -0.13, RARITY_COLOR.COMMON);
  stone(0.42, -0.3, PEBBLE_LIGHT);
  ctx.beginPath();
  ctx.ellipse(-0.38, -0.38, 0.21, 0.1, -0.49, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();
}

/** A Radiant's own sign, whatever its rarity: the four-pointed star of the map, in the colours light falls into. */
export function drawRadiantBadge(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const star = (k: number): void => {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const reach = k * (i % 2 ? 0.48 : 1.26);
      const a = (i * Math.PI) / 4 - Math.PI / 2;
      ctx.lineTo(Math.cos(a) * reach, Math.sin(a) * reach);
    }
    ctx.closePath();
  };
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, r);
  ctx.lineJoin = 'round';
  star(1);
  ctx.strokeStyle = '#2b1a14';
  ctx.lineWidth = 0.34;
  ctx.stroke();
  const g = ctx.createLinearGradient(-0.8, -0.8, 0.8, 0.8);
  ['#FF6FB5', '#FFC94A', '#6BE58F', '#4FC3FF', '#A877FF'].forEach((c, i) => g.addColorStop(i / 4, c));
  ctx.fillStyle = g;
  ctx.fill();
  star(0.46);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();
}
