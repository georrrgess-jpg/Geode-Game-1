/** The rough geode at the end of the track, whole and in pieces. Every scene starts from this one picture. */
import { sprite } from '../../render/sprites';
import type { Shell } from './types';

type Ctx = CanvasRenderingContext2D;

/** The picture shows 2.36 geode radii of 100 design px. */
export const REST = 236;
const PX = 560;
/** Side of one piece's cell in the sheet of pieces. */
const CELL = 300;

export const canvas = (w: number, h: number, paint: (ctx: Ctx) => void): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) paint(ctx);
  return c;
};

/** What the notch and the home bar take from each side of an opening, in px (the names are in opening.css). */
export function insets(node: Element): Record<'t' | 'r' | 'b' | 'l', number> {
  const css = getComputedStyle(node);
  const of = (side: string): number => parseFloat(css.getPropertyValue(`--in-${side}`)) || 0;
  return { t: of('t'), r: of('r'), b: of('b'), l: of('l') };
}

/** Corner points of the pieces, in picture units: the middle column follows the seam, the rest is broken at will. */
const COLS = [
  [[-0.05, -0.05], [0.24, -0.05], [0.53, -0.05], [0.79, -0.05], [1.05, -0.05]],
  [[-0.05, 0.31], [0.21, 0.37], [0.545, 0.3], [0.8, 0.36], [1.05, 0.29]],
  [[-0.05, 0.63], [0.29, 0.6], [0.51, 0.66], [0.74, 0.62], [1.05, 0.68]],
  [[-0.05, 1.05], [0.25, 1.05], [0.52, 1.05], [0.77, 1.05], [1.05, 1.05]],
] as const;

/** A plain grey boulder, for when the picture could not be had. */
let plain: HTMLCanvasElement | null = null;
const boulder = (): HTMLCanvasElement => (plain ??= canvas(PX, PX, (c) => {
  c.translate(PX / 2, PX / 2);
  const g = c.createRadialGradient(-70, -90, 10, 0, 0, 250);
  g.addColorStop(0, '#d8d0c4');
  g.addColorStop(0.5, '#8f8b88');
  g.addColorStop(1, '#4a4346');
  c.fillStyle = g;
  c.strokeStyle = '#2a130c';
  c.lineWidth = 8;
  c.beginPath();
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    const r = 222 + (i % 3) * 7;
    c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  c.closePath();
  c.fill();
  c.stroke();
}));

export const restPicture = (): CanvasImageSource => sprite('vault/roll_rest') ?? boulder();

/** The seam of a Primordial: this colour stands for a line of its own, see `chargeSeam`. Its light is gold. */
export const EMBER = '#ff4a3d';
export const GOLD = '#ffc53f';

/** White-hot in the middle, then gold, an ember edge, and burnt black where it has eaten into the stone. */
function chargeSeam(ctx: Ctx, pic: CanvasImageSource, size: number): void {
  const layer = canvas(size, size, () => undefined);
  const c = layer.getContext('2d');
  if (!c) return;
  ctx.clearRect(0, 0, size, size);
  for (const [color, wide] of [['#120300', 0.02], [EMBER, 0.0135], [GOLD, 0.0075], ['#ffffff', 0]] as const) {
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, size, size);
    const n = wide ? 14 : 1;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      c.drawImage(pic, Math.cos(a) * wide * size, Math.sin(a) * wide * size, size, size);
    }
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = color;
    c.fillRect(0, 0, size, size);
    ctx.drawImage(layer, 0, 0);
  }
  ctx.globalAlpha = 1;
}

/** The light in the seam, in one colour with a white heart. Of the ember seam only the resting picture is ever asked for. */
export function tintSeam(ctx: Ctx, pic: CanvasImageSource, size: number, color: string, sx = 0, sy = 0, cell = 0): void {
  const take = (): void => (cell ? ctx.drawImage(pic, sx, sy, cell, cell, 0, 0, size, size) : ctx.drawImage(pic, 0, 0, size, size));
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  if (color === EMBER && !cell) return chargeSeam(ctx, pic, size);
  ctx.clearRect(0, 0, size, size);
  take();
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.25;
  take();
  ctx.globalAlpha = 1;
}

export function createShell(ctx: Ctx, at: { x: number; y: number; u: number }, color: string): Shell {
  const rest = restPicture();
  const light = sprite('vault/roll_restseam');
  const seam = canvas(PX, PX, (c) => light && tintSeam(c, light, PX, color));
  const cells: Array<{ x: number; y: number; ox: number; oy: number }> = [];
  const sheet = canvas(CELL * 4, CELL * 3, (c) => {
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 4; col++) {
        const corners = [COLS[row]![col]!, COLS[row]![col + 1]!, COLS[row + 1]![col + 1]!, COLS[row + 1]![col]!];
        const mx = (Math.max(0.05, corners[0]![0], corners[3]![0] - 0.02) + Math.min(0.95, corners[1]![0])) / 2;
        const my = (Math.max(0.04, corners[0]![1]) + Math.min(0.96, corners[2]![1])) / 2;
        const ox = mx * PX - CELL / 2;
        const oy = my * PX - CELL / 2;
        const one = canvas(CELL, CELL, (p) => {
          const cut = (dx: number, dy: number): void => {
            p.save();
            p.translate(dx - ox, dy - oy);
            p.beginPath();
            // a jagged edge: each side is broken twice, the same way for the two pieces that share it
            corners.forEach((a, i) => {
              const b = corners[(i + 1) % 4]!;
              const jag = ((a[0] + b[0]) * 37 + (a[1] + b[1]) * 53) % 1;
              const [nx, ny] = [b[1] - a[1], a[0] - b[0]];
              const way = i < 2 ? 1 : -1;
              p.lineTo(a[0] * PX, a[1] * PX);
              for (const [k, s] of way > 0 ? [[0.33, 1], [0.67, -0.7]] as const : [[0.33, -0.7], [0.67, 1]] as const) {
                const out = s * way * (0.05 + 0.07 * jag);
                p.lineTo((a[0] + (b[0] - a[0]) * k + nx * out) * PX, (a[1] + (b[1] - a[1]) * k + ny * out) * PX);
              }
            });
            p.closePath();
            p.clip();
            p.drawImage(rest, 0, 0, PX, PX);
            p.restore();
          };
          // the broken side first, dark, then the face over it
          cut(9, 13);
          p.globalCompositeOperation = 'source-atop';
          p.fillStyle = '#3b2c27';
          p.fillRect(0, 0, CELL, CELL);
          p.globalCompositeOperation = 'source-over';
          cut(0, 0);
        });
        c.drawImage(one, col * CELL, row * CELL);
        cells.push({ x: (mx - 0.5) * REST, y: (my - 0.5) * REST, ox, oy });
      }
    }
  });
  return {
    pieces: cells,
    whole(glow, dx = 0, dy = 0, sx = 1, sy = sx, turn = 0) {
      ctx.save();
      ctx.translate(at.x + dx, at.y + dy);
      ctx.rotate(turn);
      ctx.scale(at.u * sx, at.u * sy);
      ctx.drawImage(rest, -REST / 2, -REST / 2, REST, REST);
      if (glow > 0) {
        ctx.globalAlpha = Math.min(1, glow);
        ctx.drawImage(seam, -REST / 2, -REST / 2, REST, REST);
      }
      ctx.restore();
    },
    piece(i, dx, dy, turn, scale = 1, alpha = 1) {
      const cell = cells[i];
      if (!cell || alpha <= 0 || scale <= 0) return;
      const k = (REST / PX) * at.u * scale;
      ctx.save();
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.translate(at.x + cell.x * at.u + dx, at.y + cell.y * at.u + dy);
      ctx.rotate(turn);
      ctx.scale(k, k);
      ctx.drawImage(sheet, (i % 4) * CELL, ((i / 4) | 0) * CELL, CELL, CELL, -CELL / 2, -CELL / 2, CELL, CELL);
      ctx.restore();
    },
  };
}
