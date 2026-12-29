/** What the looks of clockprince, rosequartz, sungolem, deepdiver and firstspark share: rows that change size, and small shapes drawn by path. Nothing here makes an object in a frame. */
import { TAU, type Ctx } from '../../render/fxMath';
import { easeInOut, span, type Hatch } from '../cast/_hatch';
import type { HatchStage } from '../types';

/** A part whose size changes while it lives: its row stands in every pose and live() writes into it. */
export type Row = [dx: number, dy: number, turn: number, sx: number, sy: number];
export const row = (sx = 1, sy = sx): Row => [0, 0, 0, sx, sy];
export const size = (r: Row, x: number, y = x): void => {
  r[3] = x;
  r[4] = y;
};
export const set5 = (r: Row, dx: number, dy: number, turn: number, sx: number, sy = sx): void => {
  r[0] = dx; r[1] = dy; r[2] = turn; r[3] = sx; r[4] = sy;
};
export const HUSH = [0, 0, 0, 1, 0] as const;

/** A gear as a path, its hole in it: fill with 'evenodd'. */
export function gearPath(ctx: Ctx, x: number, y: number, r: number, teeth: number, turn: number): void {
  ctx.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a = turn + (i / teeth) * TAU;
    const s = TAU / teeth;
    for (let j = 0; j < 4; j++) {
      const b = a + s * (j === 0 ? 0 : j === 1 ? 0.18 : j === 2 ? 0.46 : 0.64);
      const q = j === 1 || j === 2 ? r : r * 0.76;
      if (i + j) ctx.lineTo(x + Math.cos(b) * q, y + Math.sin(b) * q);
      else ctx.moveTo(x + Math.cos(b) * q, y + Math.sin(b) * q);
    }
  }
  ctx.closePath();
  ctx.moveTo(x + r * 0.36, y);
  ctx.arc(x, y, r * 0.36, 0, TAU, true);
}

export function heartPath(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.95);
  ctx.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.75, y - r * 1.15, x, y - r * 0.42);
  ctx.bezierCurveTo(x + r * 0.75, y - r * 1.15, x + r * 1.5, y - r * 0.1, x, y + r * 0.95);
}
/** A point with a few arms, long and thin. */
export function starPath(ctx: Ctx, x: number, y: number, r: number, inner: number, n: number, turn: number): void {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = turn + (i / n) * Math.PI;
    const q = i % 2 ? inner : r;
    if (i) ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    else ctx.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  ctx.closePath();
}

export interface Near { from: number; to: number; zoom: number; /** What is `tall` units high must stay on the screen, whatever its shape. */ tall: number; dx?: number }
/** Goes near for the last picture: larger, his feet at two thirds of the height where the screen is tall enough. */
export function framed(s: HatchStage, near: Near, draw: (h: Hatch, t: number) => void): (h: Hatch, t: number) => void {
  const k = Math.min(s.w / 184, (s.h * 0.94) / 178);
  const zoom = Math.max(1, Math.min(near.zoom, (s.h * 0.86) / (near.tall * k)));
  const feet = Math.min(s.h * 0.93, Math.max(s.h * 0.667, s.h * 0.06 + near.tall * k * zoom));
  const dy = (feet - s.h * 0.5) / k - 72;
  return (h, t) => {
    const e = easeInOut(span(t, near.from, near.to));
    const { ctx } = h;
    ctx.save();
    ctx.translate((near.dx ?? 0) * e, dy * e);
    ctx.scale(1 + (zoom - 1) * e, 1 + (zoom - 1) * e);
    draw(h, t);
    ctx.restore();
  };
}
