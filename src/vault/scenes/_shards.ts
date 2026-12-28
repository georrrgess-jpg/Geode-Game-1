/**
 * The picture of the room, broken: nine fixed plates of the screen that tilt and drift apart, and come
 * back as the obsidian frame round the skin. Every plate has six corners in both shapes, so one can turn
 * into the other on its way.
 */
import { hash, TAU } from '../../render/fxMath';

type Ctx = CanvasRenderingContext2D;

export const CORNERS = 6;

/** Corners in the unit square, clockwise. They meet a little above the middle, where the geode lay. */
const ROOM: readonly (readonly number[])[] = [
  [0, 0, 0.42, 0, 0.3, 0.24, 0, 0.34],
  [0.42, 0, 1, 0, 1, 0.22, 0.66, 0.3],
  [0.42, 0, 0.66, 0.3, 0.49, 0.45, 0.3, 0.24],
  [0.66, 0.3, 1, 0.22, 1, 0.52, 0.74, 0.55, 0.49, 0.45],
  [0.74, 0.55, 1, 0.52, 1, 0.8, 0.68, 0.78],
  [0.68, 0.78, 1, 0.8, 1, 1, 0.34, 1, 0.4, 0.74],
  [0.49, 0.45, 0.74, 0.55, 0.68, 0.78, 0.4, 0.74, 0.26, 0.58],
  [0, 0.66, 0.26, 0.58, 0.4, 0.74, 0.34, 1, 0, 1],
  [0, 0.34, 0.3, 0.24, 0.49, 0.45, 0.26, 0.58, 0, 0.66],
];
/** Which place in the ring each plate takes, clockwise from the top: the way it came, never crossing another. */
const SEAT = [8, 1, 0, 2, 3, 4, 5, 6, 7];

export interface Shard {
  /** Corners about the plate's middle, CSS px of the screen. */
  room: Float32Array;
  x: number;
  y: number;
  /** Corners about the middle of the plate in the frame round the skin. */
  ring: Float32Array;
  rx: number;
  ry: number;
  /** Its cell in the picture of the finished frame, and the middle of its box there, from the middle of the plate. */
  cell: number;
  mx: number;
  my: number;
  /** 0 far, 1 close to the eye: the close ones pass first. */
  depth: number;
  turn: number;
  /** The box of the plate in the room picture, about its middle. */
  box: readonly [number, number, number, number];
}

/** Halve the longest sides until there are six corners. */
function six(flat: readonly number[]): number[] {
  const p = [...flat];
  while (p.length < CORNERS * 2) {
    let at = 0;
    let most = -1;
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length;
      const d = Math.hypot(p[j]! - p[i]!, p[j + 1]! - p[i + 1]!);
      if (d > most) [most, at] = [d, i];
    }
    const j = (at + 2) % p.length;
    p.splice(at + 2, 0, (p[at]! + p[j]!) / 2, (p[at + 1]! + p[j + 1]!) / 2);
  }
  return p;
}

function centred(p: readonly number[]): { x: number; y: number; own: Float32Array } {
  let x = 0;
  let y = 0;
  for (let i = 0; i < p.length; i += 2) {
    x += p[i]! / CORNERS;
    y += p[i + 1]! / CORNERS;
  }
  return { x, y, own: Float32Array.from(p, (v, i) => v - (i % 2 ? y : x)) };
}

/** The ring round the skin: nine splinters of black glass, long and short by turns, each with its own point. */
function seat(n: number, u: number): number[] {
  const gap = 0.02;
  const mid = -Math.PI / 2 + (n / 9) * TAU;
  const [a0, a1] = [mid - Math.PI / 9 + gap, mid + Math.PI / 9 - gap];
  const at = (a: number, r: number): [number, number] => [Math.cos(a) * r * u, Math.sin(a) * r * u];
  // the top one stands up like a crest; those at the foot stay short, there the words begin
  const point = n === 0 ? 204 : n === 4 || n === 5 ? 160 : n % 2 ? 158 + 8 * hash(n * 3.7) : 184;
  const tip = mid + (n === 0 ? 0 : (hash(n * 9.1) - 0.5) * 0.2);
  return [...at(a0, 112), ...at(a0 + 0.03, 140), ...at(tip, point), ...at(a1 - 0.03, 137), ...at(a1, 112), ...at(mid, 106)];
}

/** Start a list of corners where another list starts, so that a plate does not turn inside out on its way. */
function aligned(own: Float32Array, to: Float32Array): Float32Array {
  let best = own;
  let least = Infinity;
  for (let k = 0; k < CORNERS; k++) {
    const turned = Float32Array.from(own, (_, i) => own[(i + k * 2) % own.length]!);
    let sum = 0;
    for (let i = 0; i < CORNERS; i++) {
      const a = Math.atan2(turned[i * 2 + 1]!, turned[i * 2]!) - Math.atan2(to[i * 2 + 1]!, to[i * 2]!);
      sum += 1 - Math.cos(a);
    }
    if (sum < least) [least, best] = [sum, turned];
  }
  return best;
}

/** The crack starts at `hub`: the plates are pulled so that they meet there. */
const pulled = (v: number, from: number, hub: number): number => (v < from ? (v / from) * hub : hub + ((v - from) / (1 - from)) * (1 - hub));

export function makeShards(w: number, h: number, hubX: number, hubY: number, u: number): Shard[] {
  return ROOM.map((flat, i) => {
    const a = centred(six(flat).map((v, k) => (k % 2 ? pulled(v, 0.45, hubY) * h : pulled(v, 0.49, hubX) * w)));
    const b = centred(seat(SEAT[i]!, u));
    let [x0, y0, x1, y1] = [0, 0, 0, 0];
    for (let k = 0; k < a.own.length; k += 2) {
      x0 = Math.min(x0, a.own[k]!);
      x1 = Math.max(x1, a.own[k]!);
      y0 = Math.min(y0, a.own[k + 1]!);
      y1 = Math.max(y1, a.own[k + 1]!);
    }
    const middle = (axis: number): number => {
      const all = b.own.filter((_, k) => k % 2 === axis);
      return (Math.min(...all) + Math.max(...all)) / 2;
    };
    return {
      cell: SEAT[i]!, mx: middle(0), my: middle(1),
      room: a.own, x: a.x, y: a.y,
      ring: aligned(b.own, a.own), rx: b.x, ry: b.y,
      depth: 0.25 + 0.75 * hash(i * 4.3 + 2), turn: (hash(i * 2.9 + 1) - 0.5) * 2,
      box: [x0, y0, x1 - x0, y1 - y0],
    };
  });
}

/** One coordinate of corner `i`, `k` 0 in the room and 1 in the ring; `axis` 0 for x and 1 for y. */
export const corner = (s: Shard, i: number, axis: 0 | 1, k: number): number => {
  const n = i * 2 + axis;
  return s.room[n]! + (s.ring[n]! - s.room[n]!) * k;
};

/** The outline of a plate between its two shapes, `k` 0 in the room and 1 in the ring. */
export function shardPath(c: Ctx, s: Shard, k: number, dx = 0, dy = 0): void {
  c.beginPath();
  for (let i = 0; i < CORNERS * 2; i += 2) {
    const x = s.room[i]! + (s.ring[i]! - s.room[i]!) * k + dx;
    const y = s.room[i + 1]! + (s.ring[i + 1]! - s.room[i + 1]!) * k + dy;
    if (i) c.lineTo(x, y);
    else c.moveTo(x, y);
  }
  c.closePath();
}

/** The cracks between the plates while they still lie together, each running out from the middle as `k` goes from 0 to 1. */
export function crackPath(c: Ctx, w: number, h: number, hubX: number, hubY: number, k: number): void {
  c.beginPath();
  for (const flat of ROOM) {
    for (let i = 0; i < flat.length; i += 2) {
      const j = (i + 2) % flat.length;
      let [ax, ay, bx, by] = [flat[i]!, flat[i + 1]!, flat[j]!, flat[j + 1]!];
      if ((ax === bx && ax % 1 === 0) || (ay === by && ay % 1 === 0)) continue; // the edge of the screen
      const da = Math.hypot(ax - 0.49, ay - 0.45);
      const db = Math.hypot(bx - 0.49, by - 0.45);
      if (da > db) continue; // every crack is in two plates: draw it once, outward
      const run = Math.min(1, Math.max(0, (k * 0.85 - da) / Math.max(0.05, db - da)));
      if (run <= 0) continue;
      bx = ax + (bx - ax) * run;
      by = ay + (by - ay) * run;
      c.moveTo(pulled(ax, 0.49, hubX) * w, pulled(ay, 0.45, hubY) * h);
      c.lineTo(pulled(bx, 0.49, hubX) * w, pulled(by, 0.45, hubY) * h);
    }
  }
}
