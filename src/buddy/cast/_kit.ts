/** Small things every buddy module shares: its parts from the rendered boxes, and habits that come round. */
import type { BuddyPart, SetPart } from '../types';
import { BOX, JOINT } from './_boxes';

export type { BuddyModule, Pose, SetPart } from '../types';
export { TIP } from './_boxes';

type Row = readonly [name: string, parent: string | null, when?: BuddyPart['when']];

/** The list is the drawing order, back to front; a parent stands before its children. */
export function partsOf(id: string, rows: readonly Row[]): BuddyPart[] {
  return rows.map(([name, parent, when]) => ({
    name,
    box: BOX[`${id}_${name}`]!,
    joint: JOINT[`${id}_${name}`]!,
    parent,
    ...(when ? { when } : {}),
  }));
}

/** 0..1 through a habit that comes every `every` seconds and lasts `long`; -1 between. */
export function habit(t: number, every: number, long: number, first = 0.55): number {
  const u = (t + every * (1 - first)) % every;
  return u < long ? u / long : -1;
}
/** Up, stay, down again: for things raised and lowered within one habit. */
export const hold = (p: number, rise = 0.2): number => {
  const k = p < rise ? p / rise : p > 1 - rise ? (1 - p) / rise : 1;
  return k <= 0 ? 0 : k * k * (3 - 2 * k);
};
export const smooth = (p: number): number => (p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p));
/** One soft breath: 2 to 3 seconds. */
export const breath = (t: number, long = 2.6): number => Math.sin((t / long) * Math.PI * 2);

/** Eyelids, open mouth: their picture is there all the time, folded away. */
export const FOLDED = [0, 0, 0, 1, 0] as const;
export const HALF = [0, 0, 0, 1, 0.42] as const;

export type Live = (t: number, set: SetPart) => void;

/** Turns a part about any point (its joint is fixed): for somersaults and spins. */
export function spinAbout(set: SetPart, id: string, part: string, cx: number, cy: number, turn: number): void {
  const j = JOINT[`${id}_${part}`]!;
  const x = j[0] - cx;
  const y = j[1] - cy;
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  set(part, c * x - s * y - x, s * x + c * y - y, turn);
}
