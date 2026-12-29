/**
 * Geode shapes and materials. The pictures are pre-rendered (art/geodes.py); this holds what the
 * live effects need: the silhouette of each place's stone and where it cracks. Canvas units are
 * radii with the geode centre at (0,0), resting on y = 0.82.
 */
import type { BreakStyle, Silhouette } from '../shared/types';
import { clamp, TAU, type Ctx, type Pt, type RGB, fillPoly, rng, tracePoly } from './geodeUtil';
import { META } from './geodeMeta';

export const FLOOR = 0.82;

export interface Material {
  deep: string;
  base: string;
  light: string;
  hi: string;
  /** Colour of the tier's own inner light (fissures, motes). */
  energy: string;
}

export const MATERIALS: Record<Silhouette, Material> = {
  pebble: { deep: '#565A4C', base: '#A9AC9B', light: '#CDCBB6', hi: '#F5EFDC', energy: '#BFFFE4' },
  cobble: { deep: '#232C42', base: '#56698A', light: '#8FA5C4', hi: '#D2E0F0', energy: '#C77BFF' },
  sandstone: { deep: '#8A3A26', base: '#D9803E', light: '#F5C478', hi: '#FFF0CE', energy: '#7CF0D8' },
  slate: { deep: '#524A66', base: '#A39DB4', light: '#C9C3D2', hi: '#F4F0F8', energy: '#E29CFF' },
  frost: { deep: '#123E8C', base: '#2F86DC', light: '#8CD4F8', hi: '#F4FDFF', energy: '#8CF0FF' },
  obsidian: { deep: '#17131A', base: '#383238', light: '#6E6266', hi: '#C9B4AC', energy: '#FF7A1F' },
  royal: { deep: '#0A3A2A', base: '#147A50', light: '#3FB880', hi: '#FFE28A', energy: '#FFD640' },
  meteor: { deep: '#10264A', base: '#33689F', light: '#6BA4DA', hi: '#D6EEFF', energy: '#7FE4FF' },
  coral: { deep: '#8A6A50', base: '#F0DDBA', light: '#FFF3DA', hi: '#FFFFFF', energy: '#FF9A84' },
};

/** The golden geode swaps the whole rock for polished gold. */
export const GOLD: Material = { deep: '#A85A05', base: '#F0A70C', light: '#FFD230', hi: '#FFFBD6', energy: '#FFE680' };

/** A gem's own shadow colour: deeper and cooler, without going muddy on yellows. */
export const shadeOf = ([r, g, b]: RGB): RGB => [r * 0.66, g * 0.4, Math.min(255, b * 0.6 + 34)];

export interface Geometry {
  kind: Silhouette;
  tier: number;
  outline: Pt[];
  /** Jagged split line, top to bottom. */
  split: Pt[];
  /** Mega-Geode cracks, each anchored on the split line. `stage` 1 appears first. */
  branches: Array<{ pts: Pt[]; stage: 1 | 2 }>;
}

export const pairs = (flat: readonly number[]): Pt[] =>
  Array.from({ length: flat.length >> 1 }, (_, i) => [flat[i * 2]!, flat[i * 2 + 1]!] as Pt);

/** A twin is the stone of its place drawn twice: how small, and how far each stands from the middle. */
export const TWIN = { k: 0.76, x: 0.36 } as const;

/** The outline of two such stones grown together, with the waist between them. */
function twinOutline(one: readonly Pt[]): Pt[] {
  const y = (v: number): number => FLOOR + (v - FLOOR) * TWIN.k;
  // walk the right-hand stone from the waist over its far side and back, then the left one the other way
  const right = one.map(([px, py]) => [TWIN.x - px * TWIN.k, y(py)] as Pt).filter((p) => p[0] >= 0);
  const at = (p: Pt): number => Math.atan2(p[1] - 0.25, p[0]);
  right.sort((a, b) => at(a) - at(b));
  return [...right, ...right.map(([px, py]) => [-px, py] as Pt).reverse()];
}

export const tracePath = (ctx: Ctx, geo: Geometry): void => tracePoly(ctx, geo.outline);

export function buildGeometry(kind: Silhouette, tier: number, seed: number, twin = false): Geometry {
  const r = rng(seed ^ 0x9e3779b9);
  const rendered = META.outline[String(tier)];
  const one: Pt[] = rendered
    ? pairs(rendered)
    : Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * TAU;
      return [Math.cos(a) * 0.9, Math.min(FLOOR, 0.06 + Math.sin(a) * 0.8)] as Pt;
    });

  const outline = twin ? twinOutline(one) : one;

  const split: Pt[] = [];
  const steps = 11;
  for (let i = 0; i <= steps; i++) {
    const y = -1.3 + (i / steps) * 2.3;
    // uneven, as stone breaks: never a saw
    split.push([(i % 2 ? 1 : -1) * (0.01 + r() * 0.05) + Math.sin(i * 0.9 + (seed % 7)) * 0.05, y]);
  }

  const branches: Geometry['branches'] = [];
  const spec: Array<[number, number, 1 | 2]> = [
    [3, -1, 1], [4, 1, 1], [6, -1, 1], [7, 1, 2], [8, -1, 2], [5, -1, 2], [9, 1, 2],
  ];
  for (const [at, side, stage] of spec) {
    const from = split[at]!;
    const line: Pt[] = [from];
    let [x, y] = from;
    let dir = (r() - 0.5) * 1.1;
    const segs = 3 + (r() < 0.5 ? 1 : 0);
    for (let s = 0; s < segs; s++) {
      dir += (s % 2 ? 1 : -1) * (0.35 + r() * 0.35);
      const l = 0.13 + r() * 0.1;
      x += side * Math.cos(dir * 0.8) * l;
      y += Math.sin(dir) * l;
      line.push([x, y]);
    }
    branches.push({ pts: line, stage });
  }
  return { kind, tier, outline, split, branches };
}

/** A polyline filled as a wedge that narrows from w0 to w1, so cracks taper like real fractures. */
export function wedge(ctx: Ctx, pts: Pt[], w0: number, w1: number, fill: string): void {
  const n = pts.length;
  if (n < 2) return;
  const left: Pt[] = [];
  const right: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)]!;
    const b = pts[Math.min(n - 1, i + 1)]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const h = (w0 + (w1 - w0) * (i / (n - 1))) / 2;
    const nx = (-(b[1] - a[1]) / len) * h;
    const ny = ((b[0] - a[0]) / len) * h;
    left.push([pts[i]![0] + nx, pts[i]![1] + ny]);
    right.push([pts[i]![0] - nx, pts[i]![1] - ny]);
  }
  fillPoly(ctx, [...left, ...right.reverse()], fill);
}

// ---------- How a stone comes apart ----------
/** Where the lid comes off (radii from the centre). */
export const CUT = -0.04;

export interface Fracture {
  /** The cracks that run out from the point of contact: the first becomes the line it parts on. */
  routes: Pt[][];
  /** Where they fork: off which of them, and how far along (0 to 1). */
  web: Array<{ pts: Pt[]; of: number; at: number }>;
}

const inShell = ([x, y]: Pt): boolean => Math.hypot(x, y - 0.02) < 0.92;

/** The torn edge of the lid, left to right. */
export const lidEdge = (seed: number, i: number): number => CUT + (((seed >> (i % 16)) & 3) / 3 - 0.5) * 0.07;

/** Everything about one break, worked out once from the rock's seed. `from` is where the hammer landed. Unit space of the shell. */
export function buildFracture(style: BreakStyle, seed: number, from: Pt, geo: Geometry): Fracture {
  const roll = rng(seed ^ 0x7c31);
  const off = (a: number): number => (roll() - 0.5) * 2 * a;
  /** A broken line through these points: sharp turns to one side and the other, as stone breaks. */
  const jag = (through: readonly Pt[], step = 0.17, amp = 0.05): Pt[] => {
    const out: Pt[] = [through[0]!];
    for (let i = 1; i < through.length; i++) {
      const [ax, ay] = through[i - 1]!;
      const [bx, by] = through[i]!;
      const long = Math.hypot(bx - ax, by - ay) || 1;
      const n = Math.max(1, Math.round(long / step));
      for (let j = 1; j <= n; j++) {
        const u = j / n;
        const side = j === n ? 0 : (j % 2 ? 1 : -1) * amp * (0.5 + roll());
        out.push([ax + (bx - ax) * u - ((by - ay) / long) * side, ay + (by - ay) * u + ((bx - ax) / long) * side]);
      }
    }
    return out;
  };
  const f: Fracture = { routes: [], web: [] };
  const [cx, cy] = from;
  if (style === 'lid') {
    // round the front of the stone, where the rendered bowl has its lip (left to right)
    const lip = META.bowl[String(geo.tier)]?.lip;
    const edge: Pt[] = lip ? pairs(lip).slice(0, 25).reverse().filter((_, i) => i % 2 === 0)
      : Array.from({ length: 13 }, (_, i) => [-0.88 + (1.76 * i) / 12, lidEdge(seed, i)]);
    if (cx >= 0) edge.reverse();
    f.routes.push([...jag([from, edge[2]!]), ...edge.slice(3)]);
  } else {
    const line = geo.split.filter(([x, y]) => y > cy && inShell([x, y * 1.05]));
    f.routes.push([...jag([from, line[0] ?? [0, 0]]), ...line.slice(1)]);
    // it runs on over the top of the stone as well
    const up = geo.split.filter(([, y]) => y <= cy).reverse();
    if (line[0] && up.length) f.web.push({ pts: [line[0], ...up], of: 0, at: 0.3 });
  }
  /** A crack that wanders as it goes, `long` radii from here. */
  const wander = ([x, y]: Pt, dir: number, long: number): Pt[] => {
    const out: Pt[] = [[x, y]];
    for (let gone = 0; gone < long;) {
      const step = Math.min(long - gone, 0.07 + roll() * 0.15) + 0.001;
      const turn = dir + off(0.62);
      x += Math.cos(turn) * step;
      y += Math.sin(turn) * step;
      gone += step;
      out.push([x, y]);
    }
    return out;
  };
  const [nx, ny] = f.routes[0]![1]!;
  const first = Math.atan2(ny - cy, nx - cx);
  const RAYS = 5;
  for (let i = 1; i <= RAYS; i++) {
    const dir = first + (i / (RAYS + 1)) * TAU + off(0.24);
    // no two alike: a long one, a short one
    const ray = wander(from, dir, (i % 2 ? 0.95 : 0.5) + roll() * 0.4);
    f.routes.push(ray);
    for (const at of i % 2 ? [0.34, 0.66] : [0.5]) {
      const n = Math.max(1, Math.round(at * (ray.length - 1)));
      f.web.push({ pts: wander(ray[n]!, dir + (roll() < 0.5 ? -1 : 1) * (0.5 + roll() * 0.45), 0.2 + roll() * 0.3), of: i, at: n / (ray.length - 1) });
    }
  }
  // the first forks too, to one side and the other
  const main = f.routes[0]!;
  for (const [at, side] of [[0.45, 1], [0.7, -1]] as const) {
    const n = Math.max(1, Math.round(at * (main.length - 1)));
    const [ax, ay] = main[n - 1]!;
    const [bx, by] = main[n]!;
    f.web.push({ pts: wander([bx, by], Math.atan2(by - ay, bx - ax) + side * (0.7 + roll() * 0.4), 0.25 + roll() * 0.3), of: 0, at: n / (main.length - 1) });
  }
  return f;
}

const rail: number[] = [];
/** The first `k` (0 to 1) of a line as a crack: `w` wide at the blow, of uneven width, and nothing at its tip. */
export function traceCrack(ctx: Ctx, pts: readonly Pt[], k: number, w: number): void {
  let long = 0;
  for (let i = 1; i < pts.length; i++) long += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
  const end = long * clamp(k);
  if (end <= 0) return;
  rail.length = 0;
  let at = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i]!;
    const p = pts[Math.max(0, i - 1)]!;
    const n = pts[Math.min(pts.length - 1, i + 1)]!;
    const step = Math.hypot(x - p[0], y - p[1]);
    if (at + step >= end && i) {
      const u = (end - at) / (step || 1);
      rail.push(p[0] + (x - p[0]) * u, p[1] + (y - p[1]) * u, 0, 0);
      break;
    }
    at += step;
    const d = Math.hypot(n[0] - p[0], n[1] - p[1]) || 1;
    const half = (w / 2) * (1 - at / end) ** 0.85 * (i % 2 ? 1.15 : 0.85);
    rail.push(x, y, (-(n[1] - p[1]) / d) * half, ((n[0] - p[0]) / d) * half);
  }
  for (let i = 0; i < rail.length; i += 4) {
    const x = rail[i]! + rail[i + 2]!;
    const y = rail[i + 1]! + rail[i + 3]!;
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  for (let i = rail.length - 4; i >= 0; i -= 4) ctx.lineTo(rail[i]! - rail[i + 2]!, rail[i + 1]! - rail[i + 3]!);
  ctx.closePath();
}
