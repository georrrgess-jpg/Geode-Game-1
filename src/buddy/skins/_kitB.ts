/** What the skins of this row share: their boxes, sizes that live, and a few shapes drawn without making anything. */
import { TAU } from '../../render/fxMath';
import type { Hatch } from '../cast/_hatch';
import type { PartPose, SetPart } from '../types';

export * as B from './_boxesB';
export {
  acting, clamp, CUSHION, easeInOut, easeOutBack, easeOutCubic, jolt, play, SEAT, span, TAU, type Hatch,
} from '../cast/_hatch';
export { breath, FOLDED, habit, hold, smooth, type BuddyModule } from '../cast/_kit';
export { partsOf, spinAbout } from '../cast/_kitNew';

/** A part whose size changes while it lives: its row stands in every pose, and live() writes into it. */
export type Row = [number, number, number, number, number];
export const row = (sx = 1, sy = sx): Row => [0, 0, 0, sx, sy];
export const size = (r: Row, sx: number, sy = sx): void => {
  r[3] = sx;
  r[4] = sy;
};
export const at = (r: Row, x: number, y: number, turn = 0): void => {
  r[0] = x;
  r[1] = y;
  r[2] = turn;
};
export const GONE: PartPose = [0, 0, 0, 0, 0];

/** The same turn for several parts about one point is their parent's work; this moves them alike. */
export const each = (set: SetPart, parts: readonly string[], dx: number, dy: number, turn: number): void => {
  for (const p of parts) set(p, dx, dy, turn);
};

/** A fixed number between 0 and 1 for the i-th of something: chance that is the same in every frame. */
export const chance = (i: number, salt = 0): number => {
  const s = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** A picture of the scene with the point px, py of its own drawing at x, y. */
export const put = (h: Hatch, name: string, x: number, y: number, px: number, py: number, turn = 0, sx = 1, sy = sx, alpha = 1): boolean =>
  h.pic(name, x - px, y - py, turn, sx, sy, alpha, px, py);

/** A star with n points round x, y, as a path to fill. */
export function starPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, inner = 0.24, n = 4, turn = 0): void {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = turn + (i / (n * 2)) * TAU - Math.PI / 2;
    const q = i % 2 ? r * inner : r;
    if (i) ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    else ctx.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  ctx.closePath();
}
