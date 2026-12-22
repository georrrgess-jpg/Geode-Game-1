/**
 * Geode geometry and the faceted rock body. Everything is in unit space: the geode centre
 * is (0,0), radius about 1, resting on y = 0.82. Results are cached as sprites.
 */
import type { Silhouette } from '../shared/types';
import { INK } from '../shared/theme';
import {
  TAU, type Ctx, type Pt, type RGB, alpha, clamp, css, fillPoly, mixRgb, rgb, rng, strokeLine,
  tracePoly, traceSmooth,
} from './geodeUtil';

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
  pebble: { deep: '#3B4268', base: '#8D95A8', light: '#C3C9D4', hi: '#FCF6E9', energy: '#BFE8FF' },
  cobble: { deep: '#121830', base: '#3E4A63', light: '#6F809B', hi: '#CBD8EA', energy: '#FFB020' },
  sandstone: { deep: '#65250F', base: '#C46A22', light: '#F0A344', hi: '#FFE5A8', energy: '#3EF0A8' },
  slate: { deep: '#140A27', base: '#3E2B5A', light: '#6C5196', hi: '#CDB2F2', energy: '#E070FF' },
  frost: { deep: '#122650', base: '#3F6C9F', light: '#85BEE2', hi: '#F4FDFF', energy: '#00E5FF' },
  obsidian: { deep: '#06040A', base: '#1C1528', light: '#46375C', hi: '#D9C8F8', energy: '#FF7A1F' },
  royal: { deep: '#161010', base: '#423634', light: '#7A6860', hi: '#F4E5C8', energy: '#FFD640' },
  meteor: { deep: '#080521', base: '#261E5E', light: '#5843A8', hi: '#D6C6FF', energy: '#C07CFF' },
};

/** The golden geode swaps the whole rock for polished gold. */
export const GOLD: Material = { deep: '#A85A05', base: '#F0A70C', light: '#FFD230', hi: '#FFFBD6', energy: '#FFE680' };

export interface Geometry {
  kind: Silhouette;
  tier: number;
  outline: Pt[];
  smooth: boolean;
  /** Jagged split line, top to bottom. */
  split: Pt[];
  /** Mega-Geode cracks, each anchored on the split line. `stage` 1 appears first. */
  branches: Array<{ pts: Pt[]; stage: 1 | 2 }>;
  /** Cross-section outline centred on the origin, used for the cut faces. */
  cut: Pt[];
}

export function tracePath(ctx: Ctx, geo: Geometry): void {
  if (geo.smooth) traceSmooth(ctx, geo.outline);
  else tracePoly(ctx, geo.outline);
}

const radial = (n: number, fn: (a: number, i: number) => Pt): Pt[] =>
  Array.from({ length: n }, (_, i) => fn(-Math.PI / 2 + (i * TAU) / n, i));

const superEllipse = (a: number, rx: number, ry: number, e: number): Pt => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [Math.sign(c) * Math.pow(Math.abs(c), 2 / e) * rx, Math.sign(s) * Math.pow(Math.abs(s), 2 / e) * ry];
};

function jitter(r: () => number, pts: Pt[], amt: number): Pt[] {
  return pts.map(([x, y]) => [x + (r() - 0.5) * amt * 2, Math.min(FLOOR, y + (r() - 0.5) * amt * 2)]);
}

function silhouette(kind: Silhouette, r: () => number): { pts: Pt[]; smooth: boolean } {
  const p1 = r() * TAU;
  const p2 = r() * TAU;
  switch (kind) {
    case 'pebble':
      return {
        smooth: true,
        pts: radial(36, (a) => {
          const k = 1 + 0.045 * Math.sin(a * 2 + p1) + 0.03 * Math.sin(a * 3 + p2);
          const [x, y] = superEllipse(a, 1.02, 0.86, 2.2);
          return [x * k, Math.min(FLOOR, y * k + 0.03)];
        }),
      };
    case 'cobble':
      return {
        smooth: false,
        pts: jitter(r, [
          [-0.42, -0.78], [0.04, -0.86], [0.5, -0.76], [0.84, -0.46], [1.0, 0.04], [0.92, 0.5],
          [0.62, 0.82], [-0.6, 0.82], [-0.94, 0.52], [-1.0, 0.02], [-0.82, -0.48],
        ], 0.05),
      };
    case 'sandstone':
      return {
        smooth: false,
        pts: radial(34, (a) => {
          const [x, y] = superEllipse(a, 0.99, 0.92, 2.8);
          // Wind-eroded ledges at the strata heights.
          const ledge = Math.sin(y * 12.5 + p1);
          const k = ledge > 0.5 ? 1.02 : ledge < -0.5 ? 0.92 : 0.975;
          return [x * k + (r() - 0.5) * 0.025, Math.min(FLOOR, y * (0.985 + r() * 0.03))];
        }),
      };
    case 'slate':
      return {
        smooth: false,
        pts: jitter(r, [
          [-0.62, -0.78], [0.1, -0.98], [0.46, -0.78], [0.82, -0.66], [0.84, -0.3], [1.03, -0.04], [0.86, 0.22],
          [0.93, 0.52], [0.56, 0.82], [-0.58, 0.82], [-0.97, 0.5], [-0.82, 0.24], [-1.02, -0.06], [-0.84, -0.42],
        ], 0.035),
      };
    case 'frost':
      return {
        smooth: false,
        pts: radial(16, (a, i) => {
          const k = (i % 2 ? 0.92 : 1.04) + (r() - 0.5) * 0.08;
          return [Math.cos(a) * 0.95 * k, Math.min(FLOOR, Math.sin(a) * 0.88 * k + 0.0)];
        }),
      };
    case 'obsidian':
      return {
        smooth: false,
        pts: jitter(r, [
          [-0.34, -0.8], [-0.06, -1.04], [0.2, -0.76], [0.56, -0.9], [0.74, -0.46], [1.03, -0.06], [0.88, 0.46],
          [0.62, 0.82], [-0.56, 0.82], [-0.99, 0.38], [-0.84, -0.14], [-0.82, -0.6],
        ], 0.03),
      };
    case 'royal':
      return {
        smooth: false,
        pts: radial(20, (a) => {
          const [x, y] = superEllipse(a, 0.98, 0.93, 2.35);
          return [x, Math.min(FLOOR, y)];
        }),
      };
    case 'meteor':
      return {
        smooth: false,
        pts: radial(21, (a) => {
          const k = 0.94 + 0.07 * Math.sin(a * 3 + p1) + (r() - 0.5) * 0.11;
          return [Math.cos(a) * 0.98 * k, Math.sin(a) * 0.86 * k - 0.1];
        }),
      };
  }
}

/** Higher tiers are physically a little grander. */
const TIER_SIZE = [0.84, 0.86, 0.87, 0.88, 0.89, 0.9, 0.91, 0.92];

export function buildGeometry(kind: Silhouette, tier: number, seed: number): Geometry {
  const r = rng(seed ^ 0x9e3779b9);
  const { pts, smooth } = silhouette(kind, r);
  const size = TIER_SIZE[tier - 1] ?? 0.9;
  const outline: Pt[] = pts.map(([x, y]) => [x * size, FLOOR + (y - FLOOR) * size]);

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

  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of outline) {
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const mid = (minY + maxY) / 2;
  const cut: Pt[] = outline.map(([x, y]) => [x, y - mid]);

  return { kind, tier, outline, smooth, split, branches, cut };
}

// ---------- Measuring ----------
/** Distance from c to the polygon boundary along angle a. */
export function rayHit(pts: Pt[], c: Pt, a: number): number {
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  let best = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i]!;
    const [x2, y2] = pts[(i + 1) % pts.length]!;
    const ex = x2 - x1;
    const ey = y2 - y1;
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((x1 - c[0]) * ey - (y1 - c[1]) * ex) / den;
    const u = ((x1 - c[0]) * dy - (y1 - c[1]) * dx) / den;
    if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6) best = Math.max(best, t);
  }
  return best;
}

export const centreOf = (geo: Geometry): Pt => [0, geo.kind === 'meteor' ? -0.1 : -0.02];

/** A point on (k = 1) or inside (k < 1) the outline, at a screen angle in degrees. */
export function rimPoint(geo: Geometry, deg: number, k = 1): Pt {
  const c = centreOf(geo);
  const a = (deg * Math.PI) / 180;
  const d = rayHit(geo.outline, c, a) * k;
  return [c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d];
}

export function wander(r: () => number, x: number, y: number, dir: number, segs: number, step: number, wobble: number): Pt[] {
  const pts: Pt[] = [[x, y]];
  for (let i = 0; i < segs; i++) {
    const d = dir + (i % 2 ? 1 : -1) * (0.25 + r() * 0.75) * wobble;
    x += Math.cos(d) * step * (0.7 + r() * 0.6);
    y += Math.sin(d) * step * (0.7 + r() * 0.6);
    pts.push([x, y]);
  }
  return pts;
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

/** Open curve through the midpoints, for flowing veins. */
export function strokeFlow(ctx: Ctx, pts: readonly Pt[], style: string, width: number): void {
  ctx.beginPath();
  ctx.moveTo(pts[0]![0], pts[0]![1]);
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i]!;
    const q = pts[i + 1]!;
    ctx.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  }
  const end = pts[pts.length - 1]!;
  ctx.lineTo(end[0], end[1]);
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** Raised metal inlay with a dark groove and a hot highlight. */
export function metalVein(ctx: Ctx, pts: Pt[], width: number, metal: 'gold' | 'silver' = 'gold', draw = strokeFlow): void {
  const cols = metal === 'gold' ? ['#8A4B0A', '#FFC52E', '#FFF6B8'] : ['#3E4C70', '#D7E3F4', '#FFFFFF'];
  draw(ctx, pts, 'rgba(25,14,35,0.7)', width * 1.85);
  draw(ctx, pts, cols[0]!, width * 1.3);
  draw(ctx, pts, cols[1]!, width * 0.85);
  ctx.save();
  ctx.translate(-width * 0.16, -width * 0.2);
  draw(ctx, pts, cols[2]!, width * 0.28);
  ctx.restore();
}

export function speckle(ctx: Ctx, r: () => number, count: number, colors: string[], min: number, max: number): void {
  for (let i = 0; i < count; i++) {
    const x = (r() - 0.5) * 2.1;
    const y = (r() - 0.55) * 1.95;
    const s = min + r() * r() * (max - min);
    ctx.fillStyle = colors[(r() * colors.length) | 0]!;
    ctx.beginPath();
    ctx.ellipse(x, y, s * (1 + r() * 0.5), s * 0.8, r() * 3, 0, TAU);
    ctx.fill();
  }
}

// ---------- Crystal points ----------
/** A gem's own shadow colour: deeper and cooler, without going muddy on yellows. */
export const shadeOf = ([r, g, b]: RGB): RGB => [r * 0.66, g * 0.4, Math.min(255, b * 0.6 + 34)];
/** A six-sided crystal point growing from (x, y). Used on shells, in caverns and bursts. */
export function shard(
  ctx: Ctx, x: number, y: number, angle: number, len: number, w: number, color: string, color2: string, lw: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const base = rgb(color);
  const pale = rgb(color2);
  const night = shadeOf(base);
  const white: RGB = [255, 255, 255];
  const sh = -len + Math.min(len * 0.4, w * 1.8);
  const a: Pt = [-w * 0.82, 0];
  const b: Pt = [-w * 0.28, w * 0.24];
  const c: Pt = [w * 0.42, w * 0.2];
  const d: Pt = [w * 0.82, 0];
  const a2: Pt = [-w, sh + w * 0.1];
  const b2: Pt = [-w * 0.32, sh + w * 0.46];
  const c2: Pt = [w * 0.46, sh + w * 0.38];
  const d2: Pt = [w, sh];
  const tip: Pt = [-w * 0.04, -len];
  fillPoly(ctx, [a, b, b2, a2], css(mixRgb(base, pale, 0.55)));
  fillPoly(ctx, [b, c, c2, b2], css(base));
  fillPoly(ctx, [c, d, d2, c2], css(mixRgb(base, night, 0.8)));
  fillPoly(ctx, [a2, b2, tip], css(mixRgb(pale, white, 0.55)));
  fillPoly(ctx, [b2, c2, tip], css(mixRgb(pale, base, 0.3)));
  fillPoly(ctx, [c2, d2, tip], css(mixRgb(base, night, 0.35)));
  // Light caught inside the stone, rising from the base.
  fillPoly(ctx, [[-w * 0.2, -w * 0.05], [w * 0.36, sh * 0.62], [w * 0.3, -w * 0.02]], alpha(color2, 0.6));
  strokeLine(ctx, [[-w * 0.6, sh + w * 0.5], [-w * 0.55, -len * 0.14]], 'rgba(255,255,255,0.85)', w * 0.16);
  strokeLine(ctx, [b2, tip, c2], 'rgba(255,255,255,0.5)', lw * 0.35);
  ctx.beginPath();
  tracePoly(ctx, [a, a2, tip, d2, d, c, b]);
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
  ctx.stroke();
  ctx.restore();
}

// ---------- Faceted rock ----------
export interface RockStyle {
  /** Number of facets. */
  cells: number;
  /** Vertical stretch of the facet grid: >1 gives flat horizontal slabs. */
  slab?: number;
  /** Rotation of the facet grid, radians. */
  tilt?: number;
  /** How randomly facets are angled. */
  rough?: number;
  /** Opacity of the facets over the smooth dome underneath. */
  facet?: number;
  /** Strength of the bevelled edges. */
  bevel?: number;
}

const L3: [number, number, number] = [-0.52, -0.66, 0.54];

export function ramp(mat: Material, k: number): RGB {
  const v = clamp(k);
  if (v < 0.42) return mixRgb(rgb(mat.deep), rgb(mat.base), v / 0.42);
  if (v < 0.74) return mixRgb(rgb(mat.base), rgb(mat.light), (v - 0.42) / 0.32);
  return mixRgb(rgb(mat.light), rgb(mat.hi), (v - 0.74) / 0.26);
}

/** Keep the part of `poly` nearer to p than to q. */
function halfPlane(poly: Pt[], p: Pt, q: Pt): Pt[] {
  const nx = q[0] - p[0];
  const ny = q[1] - p[1];
  const mid = ((p[0] + q[0]) / 2) * nx + ((p[1] + q[1]) / 2) * ny;
  const out: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const da = a[0] * nx + a[1] * ny - mid;
    const db = b[0] * nx + b[1] * ny - mid;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

export interface Cell {
  seed: Pt;
  poly: Pt[];
  /** Lit amount 0..1. */
  k: number;
  /** Decides how the plane breaks into two shades. */
  split: number;
}

/** Voronoi facets laid over a dome: each cell is one flat plane of rock with its own tilt. */
export function rockCells(geo: Geometry, r: () => number, style: RockStyle): Cell[] {
  const n = style.cells;
  const slab = style.slab ?? 1;
  const tilt = style.tilt ?? 0;
  const rough = style.rough ?? 0.5;
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  // Seeds live in a rotated, squashed frame so slabs come out as layers.
  const to = ([x, y]: Pt): Pt => [x * cos + y * sin, (-x * sin + y * cos) * slab];
  const from = ([u, v]: Pt): Pt => [u * cos - (v / slab) * sin, u * sin + (v / slab) * cos];
  const c = centreOf(geo);
  // Unevenly spaced seeds: a few big planes among many small breaks, never a tiled look.
  const seeds: Pt[] = [];
  const spacing = 1.6 / Math.sqrt(n);
  for (let tries = 0; seeds.length < n && tries < n * 14; tries++) {
    const a = r() * TAU;
    const d = Math.sqrt(r()) * 0.98 * rayHit(geo.outline, c, a);
    const x = c[0] + Math.cos(a) * d;
    const y = c[1] + Math.sin(a) * d;
    const keep = spacing * (0.35 + r() * r() * 1.3);
    const [u, v] = to([x, y]);
    const near = seeds.some((q) => {
      const [qu, qv] = to(q);
      return Math.hypot(u - qu, (v - qv) / Math.max(1, slab * 0.8)) < keep;
    });
    if (!near) seeds.push([x, y]);
  }
  const mapped = seeds.map(to);
  // Bend the grid: a shared corner moves the same way for every plane that meets there.
  const p1 = r() * TAU;
  const p2 = r() * TAU;
  const warp = ([x, y]: Pt): Pt => [
    x + Math.sin(y * 7.3 + x * 3.1 + p1) * 0.085,
    y + Math.sin(x * 8.1 - y * 2.7 + p2) * 0.085,
  ];
  return seeds.map((seed, i) => {
    let poly: Pt[] = [[-4, -4 * slab], [4, -4 * slab], [4, 4 * slab], [-4, 4 * slab]];
    const me = mapped[i]!;
    for (let j = 0; j < mapped.length; j++) if (j !== i) poly = halfPlane(poly, me, mapped[j]!);
    const dx = seed[0] - c[0];
    const dy = seed[1] - c[1];
    const full = rayHit(geo.outline, c, Math.atan2(dy, dx)) || 1;
    const d = Math.min(1, Math.hypot(dx, dy) / full);
    const len = Math.hypot(dx, dy) || 1;
    const nx = (dx / len) * d + (r() - 0.5) * rough;
    const ny = (dy / len) * d + (r() - 0.5) * rough;
    const nz = Math.sqrt(Math.max(0.08, 1 - d * d * 0.94));
    const l = (nx * L3[0] + ny * L3[1] + nz * L3[2]) / Math.hypot(nx, ny, nz);
    return { seed, poly: poly.map(from).map(warp), k: clamp(0.42 + (l - 0.38) * 0.86), split: r() };
  });
}

/** The lit body of the stone: dome, facets and bevels. Call with the silhouette already clipped. */
export function paintRock(ctx: Ctx, geo: Geometry, mat: Material, cells: Cell[], style: RockStyle): void {
  const dome = ctx.createRadialGradient(-0.4, -0.48, 0.05, -0.08, -0.02, 1.4);
  dome.addColorStop(0, mat.hi);
  dome.addColorStop(0.24, mat.light);
  dome.addColorStop(0.6, mat.base);
  dome.addColorStop(1, mat.deep);
  ctx.fillStyle = dome;
  ctx.fillRect(-1.5, -1.5, 3, 3);

  ctx.globalAlpha = style.facet ?? 0.9;
  for (const cell of cells) {
    if (cell.poly.length < 3) continue;
    const [sx, sy] = cell.seed;
    const g = ctx.createLinearGradient(sx - 0.14, sy - 0.18, sx + 0.14, sy + 0.18);
    g.addColorStop(0, css(ramp(mat, cell.k + 0.11)));
    g.addColorStop(1, css(ramp(mat, cell.k - 0.09)));
    fillPoly(ctx, cell.poly, g);
    ctx.strokeStyle = g;
    ctx.lineWidth = 0.008;
    ctx.stroke();
    // A second break across the plane, so it reads as chipped stone.
    const m = cell.poly.length;
    if (cell.split < 0.72 && m >= 4) {
      const at = Math.floor(cell.split * 97) % m;
      const part = Array.from({ length: Math.ceil(m / 2) }, (_, i) => cell.poly[(at + i) % m]!);
      const away = part[1]!;
      const lit = (away[0] - sx) * -0.6 + (away[1] - sy) * -0.8 > 0;
      fillPoly(ctx, part, css(rgb(lit ? mat.hi : mat.deep), lit ? 0.24 : 0.32));
      strokeLine(ctx, [part[0]!, part[part.length - 1]!], css(rgb(mat.hi), 0.22), 0.009);
    }
  }
  ctx.globalAlpha = 1;

  // Bevel: the edge of a plane that faces the key light catches it, the far edge falls dark.
  const bevel = style.bevel ?? 1;
  if (bevel <= 0) return;
  const hi = rgb(mat.hi);
  const lo = rgb(mat.deep);
  for (const cell of cells) {
    const [sx, sy] = cell.seed;
    for (let i = 0; i < cell.poly.length; i++) {
      const a = cell.poly[i]!;
      const b = cell.poly[(i + 1) % cell.poly.length]!;
      const ex = b[0] - a[0];
      const ey = b[1] - a[1];
      const len = Math.hypot(ex, ey);
      if (len < 0.03) continue;
      let nx = ey / len;
      let ny = -ex / len;
      if (nx * ((a[0] + b[0]) / 2 - sx) + ny * ((a[1] + b[1]) / 2 - sy) < 0) {
        nx = -nx;
        ny = -ny;
      }
      const lit = nx * -0.6 + ny * -0.8;
      if (Math.abs(lit) < 0.3) continue;
      const inset = 0.011;
      strokeLine(
        ctx,
        [[a[0] - nx * inset, a[1] - ny * inset], [b[0] - nx * inset, b[1] - ny * inset]],
        lit > 0 ? css(hi, bevel * lit * (0.1 + cell.k * 0.55)) : css(lo, bevel * -lit * 0.4),
        0.018,
      );
    }
  }
}

/** Ambient occlusion, terminator and rim light over the textured rock. Silhouette clipped. */
export function paintShade(ctx: Ctx, geo: Geometry, rim: string, bounce: string, depth = 1): void {
  ctx.save();
  ctx.globalAlpha = depth;
  // Terminator: the form turns away from the key light.
  const t = ctx.createRadialGradient(-0.34, -0.4, 0.45, -0.22, -0.26, 1.42);
  t.addColorStop(0, 'rgba(18,6,42,0)');
  t.addColorStop(0.5, 'rgba(18,6,42,0.14)');
  t.addColorStop(1, 'rgba(18,6,42,0.72)');
  ctx.fillStyle = t;
  ctx.fillRect(-1.5, -1.5, 3, 3);
  // Occlusion where the stone meets the bench.
  const ao = ctx.createLinearGradient(0, 0.3, 0, FLOOR);
  ao.addColorStop(0, 'rgba(14,4,30,0)');
  ao.addColorStop(1, 'rgba(14,4,30,0.55)');
  ctx.fillStyle = ao;
  ctx.fillRect(-1.5, 0.3, 3, 1);
  ctx.restore();

  const edge = (dx: number, dy: number, style: string, width: number): void => {
    ctx.save();
    ctx.translate(dx, dy);
    ctx.beginPath();
    tracePath(ctx, geo);
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.restore();
  };
  // Bounce light on the lower right, key light on the upper left.
  edge(-0.045, -0.062, alpha(bounce, 0.2), 0.1);
  edge(-0.026, -0.038, alpha(bounce, 0.7), 0.032);
  edge(0.042, 0.05, alpha(rim, 0.6), 0.03);
}

export function inkOutline(ctx: Ctx, geo: Geometry, lw: number): void {
  ctx.beginPath();
  tracePath(ctx, geo);
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw * 1.25;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // A heavier line under the belly seats the stone.
  ctx.save();
  ctx.beginPath();
  ctx.rect(-1.6, 0.34, 3.2, 1);
  ctx.clip();
  ctx.translate(0, lw * 0.45);
  ctx.beginPath();
  tracePath(ctx, geo);
  ctx.lineWidth = lw * 1.1;
  ctx.stroke();
  ctx.restore();
}
