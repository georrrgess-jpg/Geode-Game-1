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
  cobble: { deep: '#232C42', base: '#56698A', light: '#8FA5C4', hi: '#D2E0F0', energy: '#FFB020' },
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
    split.push([(i % 2 ? 1 : -1) * (0.035 + r() * 0.075) + 0.01, y]);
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

/** A part of the shell. Its sides are the very cracks that were seen running over the stone. */
export interface Piece {
  poly: Pt[];
  mid: Pt;
  /** The sides of it that lie on the stone: its broken edges. */
  rim: Array<[Pt, Pt]>;
  /** The part of the shell's picture it needs: left, top, right, bottom. */
  box: [number, number, number, number];
}

export interface Fracture {
  /** The cracks from the point of contact across the shell: the first runs along the line it will part on. */
  routes: Pt[][];
  /** Finer cracks off them, and how far along (0 to 1) each one starts. */
  web: Array<{ pts: Pt[]; at: number }>;
  /** For a shell that crazes: the edges of its pieces. */
  craze: Pt[][];
  pieces: Piece[];
}

const inShell = ([x, y]: Pt): boolean => Math.hypot(x, y - 0.02) < 0.92;

/** Whether a point lies on the stone, a little inside its outline. */
function onStone(geo: Geometry, [x, y]: Pt): boolean {
  const px = x / 0.94;
  const py = y / 0.94;
  let inside = false;
  const o = geo.outline;
  for (let i = 0, j = o.length - 1; i < o.length; j = i++) {
    const [ax, ay] = o[i]!;
    const [bx, by] = o[j]!;
    if (ay > py !== by > py && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

function pieceOf(poly: Pt[], geo: Geometry): Piece {
  // only what lies on the stone counts for its middle
  const seen = poly.map(([x, y]): Pt => {
    const d = Math.max(1, Math.hypot(x, y) / 0.95);
    return [x / d, y / d];
  });
  const mid: Pt = [seen.reduce((n, p) => n + p[0], 0) / seen.length, seen.reduce((n, p) => n + p[1], 0) / seen.length];
  const rim: Piece['rim'] = [];
  poly.forEach((a, i) => {
    let b = poly[(i + 1) % poly.length]!;
    let p = a;
    if (!onStone(geo, p)) [p, b] = [b, p];
    if (!onStone(geo, p)) return;
    if (!onStone(geo, b)) {
      // cut it off where it leaves the stone
      let [near, far] = [0, 1];
      for (let j = 0; j < 7; j++) {
        const u = (near + far) / 2;
        if (onStone(geo, [p[0] + (b[0] - p[0]) * u, p[1] + (b[1] - p[1]) * u])) near = u;
        else far = u;
      }
      b = [p[0] + (b[0] - p[0]) * near, p[1] + (b[1] - p[1]) * near];
    }
    rim.push([p, b]);
  });
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  return { poly, mid, rim, box: [Math.max(-1.28, Math.min(...xs)), Math.max(-1.5, Math.min(...ys)), Math.min(1.28, Math.max(...xs)), Math.min(1.02, Math.max(...ys))] };
}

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
  const f: Fracture = { routes: [], web: [], craze: [], pieces: [] };
  const [cx, cy] = from;
  const way = cx < 0 ? -1 : 1;
  if (style === 'lid') {
    // round the front of the stone, where the rendered bowl has its lip (left to right)
    const lip = META.bowl[String(geo.tier)]?.lip;
    const edge: Pt[] = lip ? pairs(lip).slice(0, 25).reverse().filter((_, i) => i % 2 === 0)
      : Array.from({ length: 13 }, (_, i) => [-0.88 + (1.76 * i) / 12, lidEdge(seed, i)]);
    if (way > 0) edge.reverse();
    f.routes = [
      [...jag([from, edge[2]!]), ...edge.slice(3)],
      jag([from, [cx - way * 0.45, -0.72], [-way * 0.55, -0.5], edge[12]!]),
    ];
  } else if (style === 'peel') {
    const rib = (x: number): Pt[] => jag([[x * 0.7, -1.5], [x, -0.5], [x * 1.05, 0.2], [x * 0.9, 1]], 0.2, 0.045);
    const near = rib(way * 0.32);
    const far = rib(-way * 0.3);
    const on = (line: Pt[]): Pt[] => line.filter(inShell);
    f.routes = [[from, ...on(near).filter((p) => p[1] > cy)], [from, [cx - way * 0.36, -0.7], ...on(far)]];
    const rim = way * 2;
    f.pieces = [
      pieceOf([...far, [-rim, 1], [-rim, -1.5]], geo),
      pieceOf([...near, [rim, 1], [rim, -1.5]], geo),
      pieceOf([...far, ...[...near].reverse()], geo),
    ];
  } else if (style === 'spin') {
    const tilt = 0.34;
    const cuts = [-0.52, -0.2, 0.12, 0.44].map((y) => jag([[-1.7, y - tilt * 1.7], [0, y + off(0.03)], [1.7, y + tilt * 1.7]], 0.24, 0.035));
    const along = (line: Pt[]): Pt[] => {
      const seen = line.filter(inShell);
      return way > 0 ? seen.reverse() : seen;
    };
    f.routes = [[from, ...along(cuts[1]!).slice(2)], [from, ...along(cuts[3]!)]];
    const lines: Pt[][] = [[[-1.7, -2.4], [1.7, -1.4]], ...cuts, [[-1.7, 1.1], [1.7, 1.5]]];
    for (let i = 1; i < lines.length; i++) f.pieces.push(pieceOf([...lines[i - 1]!, ...[...lines[i]!].reverse()], geo));
  } else if (style === 'shatter') {
    // rings and spokes round the blow, as glass gives
    const spokes = 7;
    const turn = roll() * 0.8;
    const at = [0.3, 0.78, 1.28, 2.7].map((d) => Array.from({ length: spokes }, (_, i): Pt => {
      const a = turn + ((i + off(0.2)) / spokes) * TAU;
      const far = d * (1 + off(d > 2 ? 0 : 0.16));
      return [cx + Math.cos(a) * far, cy + Math.sin(a) * far];
    }));
    // every side is torn, and both of its neighbours share the very same tear
    const torn = new Map<string, Pt[]>();
    const side = (a: Pt, b: Pt): Pt[] => {
      const there = `${a}|${b}`;
      const hit = torn.get(there);
      if (hit) return hit;
      const line = jag([a, b], 0.15, 0.032);
      torn.set(there, line);
      torn.set(`${b}|${a}`, [...line].reverse());
      return line;
    };
    const ringed = (corners: readonly Pt[]): Pt[] => corners.flatMap((p, i) => side(p, corners[(i + 1) % corners.length]!).slice(0, -1));
    f.pieces.push(pieceOf(ringed(at[0]!), geo));
    for (let ring = 1; ring < at.length; ring++) {
      for (let i = 0; i < spokes; i++) {
        const j = (i + 1) % spokes;
        const quad = [at[ring - 1]![i]!, at[ring]![i]!, at[ring]![j]!, at[ring - 1]![j]!];
        if (!quad.some(inShell) && !inShell(pieceOf(quad, geo).mid)) continue;
        f.pieces.push(pieceOf(ringed(quad), geo));
        f.craze.push(side(quad[0]!, quad[1]!), side(quad[0]!, quad[3]!));
      }
    }
    f.routes = [
      jag([from, [-way * 0.1, 0], [-way * 0.62, 0.5]]),
      jag([from, [way * 0.55, 0.1], [way * 0.3, 0.76]]),
    ];
  } else {
    const line = geo.split.filter(([x, y]) => y > cy && inShell([x, y * 1.05]));
    f.routes = [
      [...jag([from, line[0] ?? [0, 0]]), ...line.slice(1)],
      jag([from, [way * 0.72, 0], [way * 0.42, 0.58], [0.05, 0.78]]),
    ];
  }
  // finer cracks: off every other corner, turning away from the line they leave
  f.routes.forEach((route) => {
    for (let i = 1; i < route.length - 1; i++) {
      const [x, y] = route[i]!;
      const [bx, by] = route[i - 1]!;
      const dir = Math.atan2(y - by, x - bx) + (i % 2 ? 1 : -1) * (0.7 + roll() * 0.6);
      const long = 0.24 + roll() * 0.3;
      const mid: Pt = [x + Math.cos(dir) * long * 0.55, y + Math.sin(dir) * long * 0.55];
      const end = dir + off(0.7);
      f.web.push({ pts: [[x, y], mid, [mid[0] + Math.cos(end) * long * 0.5, mid[1] + Math.sin(end) * long * 0.5]], at: i / route.length });
    }
  });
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
    const half = (w / 2) * (1 - at / end) ** 0.65 * (i % 2 ? 1.25 : 0.8);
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
