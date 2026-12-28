/** The kit for buddies whose boxes lie in a file of their own (_boxesB1.ts and so on): the same tools, given the boxes. */
import { BOX as SHARED } from './_boxes';
import type { BuddyPart, SetPart } from '../types';

type Box = readonly [number, number, number, number];
type Point = readonly [number, number];
/** One boxes file: `import * as B from './_boxesB1'`. */
export interface Boxes {
  BOX: Readonly<Record<string, Box>>;
  JOINT: Readonly<Record<string, Point>>;
}
type Row = readonly [name: string, parent: string | null, when?: BuddyPart['when']];

/** The list is the drawing order, back to front; a parent stands before its children. */
export function partsOf(b: Boxes, id: string, rows: readonly Row[]): BuddyPart[] {
  // the hatching stage (Hatch.pic) looks every picture up in the shared list, so these join it
  Object.assign(SHARED, b.BOX);
  return rows.map(([name, parent, when]) => {
    const box = b.BOX[`${id}_${name}`];
    const joint = b.JOINT[`${id}_${name}`];
    if (!box || !joint) throw new Error(`no box for ${id}_${name}`);
    return { name, box, joint, parent, ...(when ? { when } : {}) };
  });
}

/** Turns a part about any point (its joint is fixed): for somersaults and spins. */
export function spinAbout(b: Boxes, set: SetPart, id: string, part: string, cx: number, cy: number, turn: number): void {
  const j = b.JOINT[`${id}_${part}`]!;
  const x = j[0] - cx;
  const y = j[1] - cy;
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  set(part, c * x - s * y - x, s * x + c * y - y, turn);
}
