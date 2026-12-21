/**
 * Geode geometry and the static shell painting. Everything is in unit space: the geode centre
 * is (0,0), radius 1, resting on y = 0.82. Results are cached as sprites by geodeRenderer.
 */
import type { Silhouette } from '../shared/types';
import { INK } from '../shared/theme';
import {
  TAU, type Ctx, type Pt, type RGB, alpha, clamp, css, fillPoly, glint, glow, mixRgb, rgb, rng,
  strokeLine, tracePoly, traceSmooth,
} from './geodeUtil';

export const FLOOR = 0.82;

export interface Material {
  deep: string;
  base: string;
  light: string;
  hi: string;
  /** Glow colour for energy cracks and inner rim light. */
  energy: string;
  bud: [string, string];
}

export const MATERIALS: Record<Silhouette, Material> = {
  pebble: { deep: '#4C5270', base: '#959CAB', light: '#C6CCD4', hi: '#F6F1E6', energy: '#9FDCFF', bud: ['#BFE6F2', '#FFFFFF'] },
  cobble: { deep: '#232A42', base: '#4A576C', light: '#7A8A9F', hi: '#C9D2DC', energy: '#FFB020', bud: ['#F7B52B', '#FFF0A8'] },
  sandstone: { deep: '#8A3D16', base: '#D47E28', light: '#F0AE55', hi: '#FFE3AA', energy: '#3EF0A8', bud: ['#17B978', '#B5F5D4'] },
  slate: { deep: '#1D1430', base: '#48375F', light: '#75609A', hi: '#C7B0EA', energy: '#F062FF', bud: ['#B23BE8', '#F4C4FF'] },
  frost: { deep: '#1E3054', base: '#46628A', light: '#86B0D2', hi: '#E8FBFF', energy: '#00E5FF', bud: ['#63D8F5', '#F0FDFF'] },
  obsidian: { deep: '#0B0911', base: '#241E30', light: '#4C405F', hi: '#BBA9DC', energy: '#FF7A1F', bud: ['#F4611A', '#FFD27A'] },
  royal: { deep: '#27211E', base: '#544C47', light: '#857B72', hi: '#EFE5D3', energy: '#FFD640', bud: ['#FACC15', '#FFF6C2'] },
  meteor: { deep: '#0F0B2A', base: '#2D2768', light: '#5A4DAC', hi: '#C9BAFF', energy: '#C07CFF', bud: ['#9A4BF0', '#8CEBFF'] },
};

export interface Spike {
  x: number;
  y: number;
  angle: number;
  len: number;
  w: number;
  front: boolean;
}

export interface Geometry {
  kind: Silhouette;
  outline: Pt[];
  smooth: boolean;
  /** Jagged split line, top to bottom. */
  split: Pt[];
  /** Branch cracks, each anchored on the split line. `stage` 1 appears first. */
  branches: Array<{ pts: Pt[]; stage: 1 | 2 }>;
  /** Teaser cracks, each starting at one of the hubs. */
  hairlines: Pt[][];
  hubs: Pt[];
  spikes: Spike[];
  /** Cross-section outline centred on the origin, used for the cut faces. */
  cut: Pt[];
}

export function tracePath(ctx: Ctx, geo: Geometry): void {
  if (geo.smooth) traceSmooth(ctx, geo.outline);
  else tracePoly(ctx, geo.outline);
}

function jitterPoly(r: () => number, pts: Pt[], amt: number): Pt[] {
  return pts.map(([x, y]) => [x + (r() - 0.5) * amt * 2, Math.min(FLOOR, y + (r() - 0.5) * amt * 2)]);
}

function radial(n: number, fn: (a: number, i: number) => Pt): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) pts.push(fn(-Math.PI / 2 + (i * TAU) / n, i));
  return pts;
}

const superEllipse = (a: number, rx: number, ry: number, e: number): Pt => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [Math.sign(c) * Math.pow(Math.abs(c), 2 / e) * rx, Math.sign(s) * Math.pow(Math.abs(s), 2 / e) * ry];
};

function silhouette(kind: Silhouette, r: () => number): { pts: Pt[]; smooth: boolean } {
  const p1 = r() * TAU;
  const p2 = r() * TAU;
  switch (kind) {
    case 'pebble':
      return {
        smooth: true,
        pts: radial(36, (a) => {
          const k = 1 + 0.035 * Math.sin(a * 2 + p1) + 0.025 * Math.sin(a * 3 + p2);
          const [x, y] = superEllipse(a, 1.0, 0.88, 2.25);
          return [x * k, Math.min(FLOOR, y * k + 0.01)];
        }),
      };
    case 'cobble':
      return {
        smooth: false,
        pts: radial(13, (a, i) => {
          const k = (i % 2 ? 0.9 : 1.0) + (r() - 0.5) * 0.11;
          const aa = a + (r() - 0.5) * 0.2;
          return [Math.cos(aa) * 0.99 * k, Math.min(FLOOR, Math.sin(aa) * 0.95 * k - 0.01)];
        }),
      };
    case 'sandstone':
      return {
        smooth: false,
        pts: radial(30, (a) => {
          const [x, y] = superEllipse(a, 0.98, 0.9, 2.9);
          // Eroded ledges at the strata heights.
          const ledge = Math.sin(y * 13 + p1);
          const k = ledge > 0.55 ? 1.0 : ledge < -0.55 ? 0.935 : 0.97;
          return [x * k + (r() - 0.5) * 0.02, Math.min(FLOOR, y * (0.985 + r() * 0.03))];
        }),
      };
    case 'slate':
      return {
        smooth: false,
        pts: jitterPoly(r, [
          [-0.6, -0.8], [0.14, -0.98], [0.74, -0.7], [0.9, -0.3], [1.0, 0.04], [0.82, 0.58],
          [0.56, 0.82], [-0.56, 0.82], [-0.94, 0.5], [-0.86, 0.02], [-0.99, -0.3],
        ], 0.035),
      };
    case 'frost':
      return {
        smooth: false,
        pts: radial(14, (a, i) => {
          const k = (i % 2 ? 0.95 : 1.02) + (r() - 0.5) * 0.06;
          return [Math.cos(a) * 0.86 * k, Math.min(FLOOR, Math.sin(a) * 0.84 * k + 0.03)];
        }),
      };
    case 'obsidian':
      return {
        smooth: false,
        pts: jitterPoly(r, [
          [-0.2, -0.99], [0.22, -0.7], [0.66, -0.8], [0.82, -0.34], [1.0, 0.18], [0.74, 0.72],
          [0.34, 0.82], [-0.48, 0.82], [-0.97, 0.42], [-0.84, -0.14], [-0.7, -0.64],
        ], 0.035),
      };
    case 'royal':
      return {
        smooth: true,
        pts: radial(32, (a) => {
          const [x, y] = superEllipse(a, 0.95, 0.93, 2.35);
          return [x, Math.min(FLOOR, y)];
        }),
      };
    case 'meteor':
      return {
        smooth: false,
        pts: radial(19, (a) => {
          const k = 0.93 + 0.07 * Math.sin(a * 3 + p1) + (r() - 0.5) * 0.1;
          return [Math.cos(a) * 0.98 * k, Math.sin(a) * 0.84 * k - 0.11];
        }),
      };
  }
}

export function buildGeometry(kind: Silhouette, seed: number): Geometry {
  const r = rng(seed ^ 0x9e3779b9);
  const { pts, smooth } = silhouette(kind, r);

  const split: Pt[] = [];
  const steps = 11;
  for (let i = 0; i <= steps; i++) {
    const y = -1.2 + (i / steps) * 2.2;
    const x = (i % 2 ? 1 : -1) * (0.035 + r() * 0.075) + 0.01;
    split.push([x, y]);
  }

  const branches: Geometry['branches'] = [];
  const spec: Array<[number, number, 1 | 2]> = [
    [2, -1, 1], [3, 1, 1], [5, -1, 1], [6, 1, 2], [8, -1, 2], [4, -1, 2], [7, 1, 2], [9, 1, 2],
  ];
  for (const [at, side, stage] of spec) {
    const from = split[at]!;
    const line: Pt[] = [from];
    let x = from[0];
    let y = from[1];
    let dir = (r() - 0.5) * 1.1;
    const segs = 3 + (r() < 0.5 ? 1 : 0);
    for (let s = 0; s < segs; s++) {
      dir += (s % 2 ? 1 : -1) * (0.35 + r() * 0.35);
      const l = 0.14 + r() * 0.11;
      x += side * Math.cos(dir * 0.8) * l;
      y += Math.sin(dir) * l;
      line.push([x, y]);
    }
    branches.push({ pts: line, stage });
  }

  const hairlines: Pt[][] = [];
  const hubs: Pt[] = [
    [-0.12 + (r() - 0.5) * 0.2, -0.14 + (r() - 0.5) * 0.2],
    [0.4 + (r() - 0.5) * 0.14, 0.34 + (r() - 0.5) * 0.14],
  ];
  const arms: Array<[number, number, number]> = [
    // hub, heading (degrees), segments
    [0, -68, 5], [0, 162, 5], [0, 42, 3], [1, -28, 3], [1, 112, 3],
  ];
  for (const [hub, deg, segs] of arms) {
    let [x, y] = hubs[hub]!;
    const line: Pt[] = [[x, y]];
    const heading = ((deg + (r() - 0.5) * 24) * Math.PI) / 180;
    for (let s = 0; s < segs; s++) {
      const dir = heading + (s % 2 ? 1 : -1) * (0.3 + r() * 0.55);
      const l = 0.1 + r() * 0.07;
      x += Math.cos(dir) * l;
      y += Math.sin(dir) * l;
      line.push([x, y]);
    }
    hairlines.push(line);
  }

  const spikes: Spike[] = [];
  if (kind === 'frost') {
    // [angle degrees, length, half width, in front of the body]
    const layout: Array<[number, number, number, boolean]> = [
      [-90, 0.36, 0.14, false], [-122, 0.3, 0.12, false], [-57, 0.33, 0.13, false], [-152, 0.3, 0.11, false],
      [-28, 0.31, 0.12, false], [178, 0.28, 0.11, false], [4, 0.27, 0.11, false], [148, 0.26, 0.1, true],
      [32, 0.27, 0.11, true], [-106, 0.2, 0.08, false], [-72, 0.22, 0.09, false],
    ];
    for (const [deg, len, w, front] of layout) {
      const a = ((deg + (r() - 0.5) * 9) * Math.PI) / 180;
      spikes.push({
        x: Math.cos(a) * 0.7, y: Math.sin(a) * 0.68 + 0.03, angle: a + Math.PI / 2,
        len: len * (0.92 + r() * 0.18), w, front,
      });
    }
  }

  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of pts) {
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const mid = (minY + maxY) / 2;
  const cut: Pt[] = pts.map(([x, y]) => [x, y - mid]);

  return { kind, outline: pts, smooth, split, branches, hairlines, hubs, spikes, cut };
}

// ---------- Faceting ----------
/** Distance from c to the polygon boundary along angle a. */
function rayHit(pts: Pt[], c: Pt, a: number): number {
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

type V3 = [number, number, number];

const LIGHT: V3 = [-0.56, -0.68, 0.47];

function lambert(a: V3, b: V3, c: V3): number {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  if (nz < 0) {
    nx = -nx;
    ny = -ny;
    nz = -nz;
  }
  const len = Math.hypot(nx, ny, nz) || 1;
  return (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) / len;
}

function ramp(mat: Material, k: number): RGB {
  const v = clamp(k);
  if (v < 0.45) return mixRgb(rgb(mat.deep), rgb(mat.base), v / 0.45);
  if (v < 0.76) return mixRgb(rgb(mat.base), rgb(mat.light), (v - 0.45) / 0.31);
  return mixRgb(rgb(mat.light), rgb(mat.hi), (v - 0.76) / 0.24);
}

interface Facet {
  p: [Pt, Pt, Pt];
  k: number;
}

function buildFacets(geo: Geometry, r: () => number): Facet[] {
  const c: Pt = [-0.06, geo.kind === 'meteor' ? -0.22 : -0.12];
  const rim: Pt[] = [];
  if (geo.smooth) {
    const stride = 3;
    for (let i = 0; i < geo.outline.length; i += stride) rim.push(geo.outline[i]!);
  } else if (geo.outline.length > 20) {
    for (let i = 0; i < geo.outline.length; i += 2) rim.push(geo.outline[i]!);
  } else rim.push(...geo.outline);
  // Smooth meshes are pushed outward so the silhouette clip trims them cleanly.
  const outer: Pt[] = rim.map(([x, y]) => [c[0] + (x - c[0]) * 1.07, c[1] + (y - c[1]) * 1.07]);

  const ang = ([x, y]: Pt): number => {
    const a = Math.atan2(y - c[1], x - c[0]) + Math.PI / 2;
    return ((a % TAU) + TAU) % TAU;
  };
  outer.sort((a, b) => ang(a) - ang(b));

  const m = Math.max(6, Math.round(outer.length * 0.6));
  const inner: Pt[] = [];
  for (let i = 0; i < m; i++) {
    const a = -Math.PI / 2 + ((i + 0.5) * TAU) / m + (r() - 0.5) * 0.35;
    const d = rayHit(geo.outline, c, a) * (0.58 + (r() - 0.5) * 0.16);
    inner.push([c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d]);
  }
  inner.sort((a, b) => ang(a) - ang(b));

  const zO = 0;
  const zI = 0.3;
  const apex: Pt = [c[0] - 0.08, c[1] - 0.1];
  const zA = 0.4;
  const facets: Facet[] = [];
  const add = (a: Pt, za: number, b: Pt, zb: number, d: Pt, zd: number): void => {
    const l = lambert([a[0], a[1], za], [b[0], b[1], zb], [d[0], d[1], zd]);
    facets.push({ p: [a, b, d], k: 0.5 + (l - 0.47) * 1.08 + (r() - 0.5) * 0.1 });
  };

  // Zip the outer and inner rings together by angle.
  const n = outer.length;
  let i = 0;
  let j = 0;
  const oa = (k: number): number => (k < n ? ang(outer[k]!) : ang(outer[k - n]!) + TAU);
  const ia = (k: number): number => (k < m ? ang(inner[k]!) : ang(inner[k - m]!) + TAU);
  while (i < n || j < m) {
    if (j >= m || (i < n && oa(i + 1) <= ia(j + 1))) {
      add(outer[i % n]!, zO, outer[(i + 1) % n]!, zO, inner[j % m]!, zI);
      i++;
    } else {
      add(inner[j % m]!, zI, inner[(j + 1) % m]!, zI, outer[i % n]!, zO);
      j++;
    }
  }
  for (let k = 0; k < m; k++) add(inner[k]!, zI, inner[(k + 1) % m]!, zI, apex, zA);
  return facets;
}

// ---------- Small pieces ----------
/** A little faceted point sticking out of the shell. */
export function miniPoint(
  ctx: Ctx, x: number, y: number, angle: number, len: number, w: number, color: string, color2: string, lw: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const sh = -len + Math.min(len * 0.4, w * 1.7);
  const lit = css(mixRgb(rgb(color), rgb(color2), 0.55));
  const dark = css(mixRgb(rgb(color), rgb('#1C0F3D'), 0.45));
  fillPoly(ctx, [[-w, 0], [0, 0], [0, sh + w * 0.35], [-w, sh]], lit);
  fillPoly(ctx, [[0, 0], [w, 0], [w, sh], [0, sh + w * 0.35]], dark);
  fillPoly(ctx, [[-w, sh], [0, sh + w * 0.35], [0, -len]], color2);
  fillPoly(ctx, [[0, sh + w * 0.35], [w, sh], [0, -len]], color);
  strokeLine(ctx, [[-w * 0.55, sh + w * 0.3], [-w * 0.55, -len * 0.14]], 'rgba(255,255,255,0.8)', w * 0.2);
  ctx.beginPath();
  tracePoly(ctx, [[-w, 0], [-w, sh], [0, -len], [w, sh], [w, 0]]);
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
  ctx.stroke();
  ctx.restore();
}

function speckle(ctx: Ctx, r: () => number, count: number, colors: string[], min: number, max: number): void {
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

function pit(ctx: Ctx, x: number, y: number, s: number, dark: string, lip: string): void {
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.ellipse(x, y, s, s * 0.7, -0.3, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = lip;
  ctx.lineWidth = s * 0.34;
  ctx.beginPath();
  ctx.ellipse(x, y + s * 0.12, s, s * 0.7, -0.3, 0.3, 2.7);
  ctx.stroke();
}

function wander(r: () => number, x: number, y: number, dir: number, segs: number, step: number, wobble: number): Pt[] {
  const pts: Pt[] = [[x, y]];
  let d = dir;
  for (let i = 0; i < segs; i++) {
    d = dir + (i % 2 ? 1 : -1) * r() * wobble;
    x += Math.cos(d) * step * (0.7 + r() * 0.6);
    y += Math.sin(d) * step * (0.7 + r() * 0.6);
    pts.push([x, y]);
  }
  return pts;
}

/** Open curve through the midpoints, for flowing marble veins. */
function strokeFlow(ctx: Ctx, pts: readonly Pt[], style: string, width: number): void {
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

/** Metallic vein with a dark groove, bright body and a hot highlight. */
function metalVein(ctx: Ctx, pts: Pt[], width: number, metal: 'gold' | 'silver', draw = strokeLine): void {
  const cols = metal === 'gold'
    ? ['#8A4B0A', '#FFC52E', '#FFF6B8']
    : ['#3E4C70', '#D7E3F4', '#FFFFFF'];
  draw(ctx, pts, 'rgba(25,14,35,0.6)', width * 1.85);
  draw(ctx, pts, cols[0]!, width * 1.3);
  draw(ctx, pts, cols[1]!, width * 0.85);
  ctx.save();
  ctx.translate(-width * 0.16, -width * 0.2);
  draw(ctx, pts, cols[2]!, width * 0.28);
  ctx.restore();
}

// ---------- Textures ----------
function texture(ctx: Ctx, geo: Geometry, r: () => number): void {
  switch (geo.kind) {
    case 'pebble': {
      speckle(ctx, r, 130, ['rgba(62,66,94,0.34)', 'rgba(255,248,232,0.5)', 'rgba(176,130,100,0.34)', 'rgba(62,66,94,0.22)'], 0.008, 0.04);
      // Pale quartz seam wrapping the pebble.
      const seam = (w: number, col: string, dy: number): void => {
        ctx.beginPath();
        ctx.moveTo(-1.1, 0.04 + dy);
        ctx.bezierCurveTo(-0.45, 0.4 + dy, 0.22, 0.02 + dy, 1.1, -0.36 + dy);
        ctx.strokeStyle = col;
        ctx.lineWidth = w;
        ctx.stroke();
      };
      seam(0.15, 'rgba(52,54,84,0.35)', 0.022);
      seam(0.11, '#E9E3D6', 0);
      seam(0.03, '#FFFFFF', -0.022);
      seam(0.022, 'rgba(120,112,130,0.55)', 0.028);
      pit(ctx, 0.46, 0.4, 0.055, 'rgba(48,50,78,0.65)', 'rgba(255,250,235,0.65)');
      pit(ctx, -0.55, -0.22, 0.038, 'rgba(48,50,78,0.6)', 'rgba(255,250,235,0.65)');
      break;
    }
    case 'cobble': {
      speckle(ctx, r, 90, ['rgba(14,18,34,0.45)', 'rgba(180,194,214,0.34)'], 0.008, 0.032);
      for (let i = 0; i < 13; i++) {
        const a = r() * TAU;
        const d = Math.sqrt(r()) * 0.82;
        pit(ctx, Math.cos(a) * d, Math.sin(a) * d * 0.85 + 0.05, 0.028 + r() * 0.055, 'rgba(14,17,32,0.72)', 'rgba(198,210,228,0.6)');
      }
      // Amber lichen patches: ragged crusts with a few bright spores.
      for (const [cx, cy, size] of [[0.46, -0.52, 0.27], [-0.6, 0.38, 0.22], [0.66, 0.46, 0.13]] as const) {
        const crust = (scale: number, fill: string, dy: number): void => {
          const pts: Pt[] = [];
          for (let j = 0; j < 17; j++) {
            const a = (j / 17) * TAU;
            const d = size * scale * (j % 2 ? 0.6 : 1) * (0.7 + r() * 0.55);
            pts.push([cx + Math.cos(a) * d * 1.25, cy + dy + Math.sin(a) * d * 0.78]);
          }
          ctx.beginPath();
          traceSmooth(ctx, pts);
          ctx.fillStyle = fill;
          ctx.fill();
        };
        crust(1.08, 'rgba(120,64,8,0.65)', 0.022);
        crust(0.98, '#D98B14', 0);
        crust(0.56, 'rgba(255,198,70,0.9)', -0.02);
        for (let i = 0; i < 9; i++) {
          ctx.fillStyle = i % 2 ? '#FFE9A0' : '#9A5206';
          ctx.beginPath();
          ctx.arc(cx + (r() - 0.5) * size * 2.2, cy + (r() - 0.5) * size * 1.3, 0.01 + r() * 0.014, 0, TAU);
          ctx.fill();
        }
      }
      break;
    }
    case 'sandstone': {
      const phase = r() * TAU;
      const line = (y: number, i: number): Pt[] => {
        const pts: Pt[] = [];
        for (let s = 0; s <= 14; s++) {
          const x = -1.2 + (s / 14) * 2.4;
          pts.push([x, y + Math.sin(x * 2.6 + phase + i * 0.9) * 0.045 + Math.sin(x * 6 + i) * 0.014 + x * 0.05]);
        }
        return pts;
      };
      const ys = [-0.7, -0.45, -0.3, -0.04, 0.14, 0.38, 0.52, 0.72, 1.1];
      const tones = ['rgba(255,214,140,0.55)', 'rgba(150,62,22,0.55)', 'rgba(255,190,96,0.42)', 'rgba(120,46,20,0.5)', 'rgba(255,228,170,0.5)', 'rgba(176,74,30,0.55)', 'rgba(255,200,110,0.36)', 'rgba(110,40,20,0.5)'];
      for (let i = 0; i < ys.length - 1; i++) {
        const a = line(ys[i]!, i);
        const b = line(ys[i + 1]!, i + 1);
        fillPoly(ctx, [...a, ...b.reverse()], tones[i]!);
      }
      for (let i = 0; i < ys.length - 1; i++) {
        const a = line(ys[i]!, i);
        strokeLine(ctx, a, 'rgba(92,34,14,0.7)', 0.024);
        strokeLine(ctx, a.map(([x, y]) => [x, y + 0.028] as Pt), 'rgba(255,232,180,0.65)', 0.017);
      }
      speckle(ctx, r, 140, ['rgba(110,44,16,0.5)', 'rgba(255,238,196,0.65)', 'rgba(16,185,129,0.4)'], 0.006, 0.022);
      break;
    }
    case 'slate': {
      for (let i = 0; i < 11; i++) {
        const y = -0.95 + i * 0.19 + (r() - 0.5) * 0.08;
        const x = -1 + r() * 0.8;
        const len = 0.5 + r() * 1.0;
        const pts: Pt[] = [[x, y + 0.2], [x + len * 0.4, y + 0.08], [x + len * 0.55, y + 0.1], [x + len, y - 0.1]];
        strokeLine(ctx, pts, 'rgba(14,8,28,0.6)', 0.022);
        strokeLine(ctx, pts.map(([px, py]) => [px, py + 0.03] as Pt), 'rgba(196,170,236,0.42)', 0.015);
      }
      for (const v of [wander(r, -0.9, 0.34, -0.25, 8, 0.2, 0.9), wander(r, 0.14, -0.9, 1.25, 7, 0.17, 0.9)]) {
        strokeFlow(ctx, v, 'rgba(206,84,232,0.22)', 0.09);
        strokeFlow(ctx, v, 'rgba(200,100,230,0.75)', 0.026);
        strokeFlow(ctx, v, 'rgba(250,215,255,0.55)', 0.008);
      }
      speckle(ctx, r, 60, ['rgba(231,190,255,0.55)', 'rgba(12,6,24,0.4)'], 0.006, 0.018);
      break;
    }
    case 'frost': {
      glow(ctx, -0.34, -0.2, 0.55, [222, 248, 255], 0.45);
      glow(ctx, 0.48, 0.42, 0.45, [130, 230, 255], 0.4);
      speckle(ctx, r, 120, ['rgba(255,255,255,0.75)', 'rgba(160,234,255,0.55)', 'rgba(20,40,80,0.28)'], 0.006, 0.02);
      for (let i = 0; i < 6; i++) {
        const a = r() * TAU;
        const x = Math.cos(a) * 0.5 * r();
        const y = Math.sin(a) * 0.55 * r() + 0.14;
        const s = 0.07 + r() * 0.07;
        for (let k = 0; k < 3; k++) {
          const t = (k * Math.PI) / 3 + 0.2;
          strokeLine(ctx, [[x - Math.cos(t) * s, y - Math.sin(t) * s], [x + Math.cos(t) * s, y + Math.sin(t) * s]], 'rgba(230,252,255,0.7)', 0.014);
        }
      }
      for (const v of [wander(r, -0.8, 0.3, -0.1, 7, 0.22, 0.8), wander(r, 0.2, 0.8, -1.3, 5, 0.2, 0.8)]) {
        strokeFlow(ctx, v, 'rgba(120,224,255,0.2)', 0.08);
        strokeFlow(ctx, v, 'rgba(226,252,255,0.6)', 0.012);
      }
      break;
    }
    case 'obsidian': {
      // Conchoidal fracture ripples.
      for (const [cx, cy, start, end, rad] of [[-0.95, -0.15, -0.5, 1.0, 0.45], [0.95, -0.55, 1.7, 3.2, 0.42], [0.25, 1.05, 3.5, 5.6, 0.55]] as const) {
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.arc(cx, cy, rad + i * 0.13, start, end);
          ctx.strokeStyle = i % 2 ? 'rgba(190,170,230,0.34)' : 'rgba(190,170,230,0.2)';
          ctx.lineWidth = 0.03 - i * 0.004;
          ctx.stroke();
        }
      }
      fillPoly(ctx, [[-0.66, -0.38], [-0.26, -0.82], [-0.4, -0.46], [-0.68, -0.06]], 'rgba(236,228,255,0.55)');
      fillPoly(ctx, [[0.4, -0.58], [0.66, -0.42], [0.74, -0.06], [0.54, -0.3]], 'rgba(214,198,255,0.4)');
      // Magma glowing through fissures.
      const fissures = [
        wander(r, -0.86, 0.46, -0.32, 6, 0.17, 1.0), wander(r, 0.08, 0.84, -1.35, 5, 0.17, 1.1),
        wander(r, 0.9, 0.3, 3.5, 4, 0.17, 1.0),
      ];
      for (const v of fissures) {
        strokeLine(ctx, v, 'rgba(255,90,10,0.22)', 0.17);
        strokeLine(ctx, v, 'rgba(255,100,10,0.5)', 0.085);
        strokeLine(ctx, v, '#FF7A1A', 0.042);
        strokeLine(ctx, v, '#FFE27A', 0.014);
      }
      speckle(ctx, r, 34, ['rgba(255,140,50,0.8)', 'rgba(220,206,255,0.55)'], 0.005, 0.016);
      break;
    }
    case 'royal': {
      for (let i = 0; i < 11; i++) {
        const v = wander(r, -1.2 + r() * 1.5, -0.9 + r() * 1.7, -0.55 + (r() - 0.5) * 0.7, 6, 0.24, 0.8);
        strokeFlow(ctx, v, 'rgba(235,224,204,0.13)', 0.13);
        strokeFlow(ctx, v, 'rgba(244,238,224,0.45)', 0.017);
      }
      const main = [
        wander(r, -1.12, 0.2, -0.34, 9, 0.27, 0.75),
        wander(r, -0.5, -1.05, 0.86, 8, 0.24, 0.8),
        wander(r, -0.1, 1.0, -0.82, 7, 0.22, 0.7),
      ];
      main.forEach((v, i) => {
        metalVein(ctx, v, i === 0 ? 0.06 : 0.032, 'gold', strokeFlow);
        const at = v[3]!;
        metalVein(ctx, wander(r, at[0], at[1], i === 0 ? 1.5 : -0.2, 4, 0.13, 0.8), 0.016, 'gold', strokeFlow);
      });
      // Gold-leaf inlays pooled along the veins.
      for (const v of main) {
        for (const at of [v[2]!, v[5]!]) {
          const pts: Pt[] = [];
          for (let j = 0; j < 7; j++) {
            const a2 = (j / 7) * TAU + r() * 0.4;
            const d = (0.022 + r() * 0.044) * (j % 2 ? 1 : 0.6);
            pts.push([at[0] + Math.cos(a2) * d * 1.2, at[1] + Math.sin(a2) * d * 0.8]);
          }
          fillPoly(ctx, pts, '#E9A91C');
          fillPoly(ctx, [pts[3]!, pts[4]!, pts[5]!, pts[6]!], '#FFE58A');
        }
      }
      speckle(ctx, r, 70, ['#FFD84A', '#FFF2A8', '#C98A12'], 0.005, 0.02);
      break;
    }
    case 'meteor': {
      glow(ctx, -0.35, -0.35, 0.7, [190, 90, 255], 0.5);
      glow(ctx, 0.45, 0.22, 0.6, [40, 200, 255], 0.34);
      glow(ctx, 0.1, -0.1, 0.45, [255, 90, 200], 0.26);
      const craters: Array<[number, number, number]> = [[0.34, -0.46, 0.2], [-0.46, 0.14, 0.17], [0.3, 0.26, 0.12], [-0.12, -0.62, 0.085], [0.66, -0.04, 0.085], [-0.04, 0.46, 0.09]];
      for (const [x, y, s] of craters) {
        ctx.fillStyle = 'rgba(12,6,40,0.7)';
        ctx.beginPath();
        ctx.ellipse(x, y, s, s * 0.82, -0.3, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(98,70,190,0.85)';
        ctx.beginPath();
        ctx.ellipse(x + s * 0.12, y + s * 0.2, s * 0.72, s * 0.52, -0.3, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(214,198,255,0.85)';
        ctx.lineWidth = s * 0.17;
        ctx.beginPath();
        ctx.ellipse(x, y + s * 0.05, s * 1.04, s * 0.86, -0.3, 0.1, 2.6);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(8,4,28,0.75)';
        ctx.beginPath();
        ctx.ellipse(x, y, s * 1.04, s * 0.86, -0.3, 3.3, 5.8);
        ctx.stroke();
      }
      speckle(ctx, r, 100, ['#FFFFFF', 'rgba(150,235,255,0.9)', 'rgba(255,160,235,0.85)', 'rgba(255,240,170,0.9)'], 0.004, 0.017);
      for (let i = 0; i < 7; i++) {
        glint(ctx, (r() - 0.5) * 1.5, (r() - 0.6) * 1.3, 0.05 + r() * 0.05, i % 2 ? '#C9F6FF' : '#FFFFFF', 0.95);
      }
      break;
    }
  }
}

function frostSpike(ctx: Ctx, s: Spike, lw: number): void {
  miniPoint(ctx, s.x, s.y, s.angle, s.len, s.w, '#6CCBEA', '#F2FDFF', lw);
}

function snowCap(ctx: Ctx, geo: Geometry, r: () => number, lw: number): void {
  const top = geo.outline.filter(([, y]) => y < -0.42).sort((a, b) => a[0] - b[0]);
  if (top.length < 3) return;
  const first = top[0]!;
  const last = top[top.length - 1]!;
  const pts: Pt[] = top.map(([x, y]) => [x * 1.02, y * 1.04]);
  ctx.beginPath();
  ctx.moveTo(first[0], first[1]);
  for (const [x, y] of pts) ctx.lineTo(x, y);
  ctx.lineTo(last[0], last[1]);
  const n = 5;
  let px = last[0];
  let py = last[1];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const x = last[0] + (first[0] - last[0]) * t;
    const y = last[1] + (first[1] - last[1]) * t - Math.sin(t * Math.PI) * 0.16;
    ctx.quadraticCurveTo((px + x) / 2, (py + y) / 2 + 0.14 + r() * 0.08, x, y);
    px = x;
    py = y;
  }
  ctx.closePath();
  const g = ctx.createLinearGradient(-0.4, -0.95, 0.3, -0.35);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(1, '#B9DCF5');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw * 0.7;
  ctx.stroke();
}

function moss(ctx: Ctx, geo: Geometry, r: () => number, lw: number): void {
  const top = geo.outline.filter(([x, y]) => y < -0.6 && x < 0.34).sort((a, b) => a[0] - b[0]);
  if (top.length < 3) return;
  const first = top[0]!;
  const last = top[top.length - 1]!;
  const over: Pt[] = top.map(([x, y], i) => [x * 1.02, y - (i % 2 ? 0.075 : 0.035) - r() * 0.02]);
  const shape = (): void => {
    ctx.beginPath();
    ctx.moveTo(first[0] - 0.02, first[1] + 0.06);
    let px = first[0];
    let py = first[1];
    for (const [x, y] of over) {
      ctx.quadraticCurveTo((px + x) / 2, Math.min(py, y) - 0.05, x, y);
      px = x;
      py = y;
    }
    ctx.quadraticCurveTo(last[0] + 0.09, last[1] - 0.02, last[0] + 0.02, last[1] + 0.08);
    const n = 6;
    px = last[0] + 0.02;
    py = last[1] + 0.08;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const x = last[0] + (first[0] - last[0]) * t;
      const y = last[1] + (first[1] - last[1]) * t + 0.07 - Math.sin(t * Math.PI) * 0.05;
      ctx.quadraticCurveTo((px + x) / 2, Math.max(py, y) + (i % 2 ? 0.2 : 0.08), x, y);
      px = x;
      py = y;
    }
    ctx.closePath();
  };
  shape();
  const g = ctx.createLinearGradient(-0.4, -1.0, -0.1, -0.56);
  g.addColorStop(0, '#6FE39A');
  g.addColorStop(0.45, '#23AD6E');
  g.addColorStop(1, '#0E6B49');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 46; i++) {
    const t = r();
    const x = first[0] + (last[0] - first[0]) * t + (r() - 0.5) * 0.1;
    const y = -0.98 + r() * 0.42;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(9,80,52,0.6)' : 'rgba(178,246,190,0.7)';
    ctx.beginPath();
    ctx.arc(x, y, 0.008 + r() * 0.017, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  shape();
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw * 0.75;
  ctx.stroke();
  // Two tiny blossoms.
  for (const t of [0.28, 0.68]) {
    const at = over[Math.floor(t * over.length)]!;
    const x = at[0];
    const y = at[1] + 0.07;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU;
      ctx.fillStyle = '#FFF4E2';
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 0.033, y + Math.sin(a) * 0.033, 0.027, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#FFB020';
    ctx.beginPath();
    ctx.arc(x, y, 0.022, 0, TAU);
    ctx.fill();
  }
}

/** Outline positions where bonus crystals sprout at higher mastery. */
function budAnchors(geo: Geometry, r: () => number, count: number): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = [];
  const cy = geo.kind === 'meteor' ? -0.11 : 0;
  const degs = [-138, -40, 12, -163];
  for (let i = 0; i < count; i++) {
    const a = ((degs[i]! + (r() - 0.5) * 14) * Math.PI) / 180;
    const d = rayHit(geo.outline, [0, cy], a);
    out.push([Math.cos(a) * d * 0.9, cy + Math.sin(a) * d * 0.9, a + Math.PI / 2]);
  }
  return out;
}

/** Paint the full static shell for a tier at a mastery level. `lw` is the ink width in unit space. */
export function paintShell(ctx: Ctx, geo: Geometry, seed: number, stars: number, lw: number): void {
  const mat = MATERIALS[geo.kind];
  const r = rng(seed ^ 0x51f15e);

  for (const s of geo.spikes) if (!s.front) frostSpike(ctx, s, lw * 0.8);

  if (stars >= 2) {
    const count = stars >= 4 ? 4 : stars >= 3 ? 3 : 2;
    const scale = stars >= 4 ? 1.04 : 0.95;
    for (const [x, y, a] of budAnchors(geo, r, count)) {
      miniPoint(ctx, x, y, a - 0.42, 0.2 * scale, 0.055, mat.bud[0], mat.bud[1], lw * 0.7);
      miniPoint(ctx, x, y, a + 0.44, 0.18 * scale, 0.05, mat.bud[0], mat.bud[1], lw * 0.7);
      miniPoint(ctx, x, y, a, 0.29 * scale, 0.072, mat.bud[0], mat.bud[1], lw * 0.7);
    }
  }

  ctx.save();
  ctx.beginPath();
  tracePath(ctx, geo);
  ctx.fillStyle = mat.base;
  ctx.fill();
  ctx.clip();

  // Bevelled facets.
  const facets = buildFacets(geo, r);
  const sharp = stars >= 3;
  const softness = geo.smooth ? (sharp ? 0.78 : 0.56) : 1;
  if (geo.smooth) {
    const g = ctx.createRadialGradient(-0.42, -0.5, 0.05, -0.05, 0, 1.42);
    g.addColorStop(0, mat.hi);
    g.addColorStop(0.28, mat.light);
    g.addColorStop(0.6, mat.base);
    g.addColorStop(1, mat.deep);
    ctx.fillStyle = g;
    ctx.fillRect(-1.2, -1.2, 2.4, 2.4);
  }
  ctx.globalAlpha = softness;
  for (const f of facets) {
    const col = css(ramp(mat, f.k));
    fillPoly(ctx, f.p, col);
    ctx.strokeStyle = col;
    ctx.lineWidth = 0.008;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Facet edges: a soft catch-light, crisp and bright from mastery 3.
  const edgeAlpha = sharp ? 0.85 : geo.smooth ? 0.04 : 0.13;
  for (const f of facets) {
    ctx.beginPath();
    tracePoly(ctx, f.p);
    ctx.strokeStyle = alpha(mat.hi, edgeAlpha * (sharp ? clamp((f.k - 0.34) * 1.9, 0.07, 1) : clamp(f.k + 0.12)));
    ctx.lineWidth = sharp ? 0.017 : 0.012;
    ctx.stroke();
  }
  if (sharp) {
    // Catch-light stars where the brightest facets meet.
    const bright = [...facets].sort((a, b) => b.k - a.k);
    for (let i = 0; i < 4; i++) {
      const f = bright[i * 2];
      if (f) glint(ctx, f.p[2]![0], f.p[2]![1], i ? 0.055 : 0.085, '#FFFFFF', 0.9);
    }
  }

  texture(ctx, geo, r);

  // Ambient occlusion toward the bench and away from the light.
  const ao = ctx.createLinearGradient(-0.45, -0.3, 0.55, 0.9);
  ao.addColorStop(0, 'rgba(20,8,40,0)');
  ao.addColorStop(0.55, 'rgba(20,8,40,0.04)');
  ao.addColorStop(1, 'rgba(20,8,40,0.46)');
  ctx.fillStyle = ao;
  ctx.fillRect(-1.3, -1.3, 2.6, 2.6);

  // Warm bounce light along the lower right rim.
  ctx.save();
  ctx.translate(-0.05, -0.065);
  ctx.beginPath();
  tracePath(ctx, geo);
  ctx.strokeStyle = 'rgba(255,196,128,0.62)';
  ctx.lineWidth = 0.05;
  ctx.stroke();
  ctx.restore();
  // Key light along the upper left rim.
  ctx.save();
  ctx.translate(0.052, 0.062);
  ctx.beginPath();
  tracePath(ctx, geo);
  ctx.strokeStyle = 'rgba(255,248,228,0.6)';
  ctx.lineWidth = 0.042;
  ctx.stroke();
  ctx.restore();

  if (stars >= 2) {
    // Inner rim glow in the tier's energy colour.
    for (const [w, a] of [[0.2, 0.13], [0.11, 0.24], [0.052, 0.72]] as const) {
      ctx.beginPath();
      tracePath(ctx, geo);
      ctx.strokeStyle = alpha(mat.energy, a);
      ctx.lineWidth = w;
      ctx.stroke();
    }
  }

  if (stars >= 4) {
    const metal = geo.kind === 'royal' ? 'silver' : 'gold';
    const veins = [
      wander(r, -0.98, -0.16, 0.12, 6, 0.17, 0.95),
      wander(r, 0.42, -0.95, 1.95, 6, 0.17, 0.95),
      wander(r, 0.98, 0.26, 3.0, 5, 0.16, 0.95),
      wander(r, -0.34, 0.86, -1.2, 4, 0.15, 0.95),
    ];
    for (const v of veins) {
      metalVein(ctx, v, 0.038, metal);
      const at = v[2]!;
      metalVein(ctx, wander(r, at[0], at[1], r() * TAU, 3, 0.1, 0.7), 0.018, metal);
      for (let i = 0; i < 4; i++) {
        const p = v[1 + ((r() * (v.length - 1)) | 0)]!;
        const x = p[0] + (r() - 0.5) * 0.16;
        const y = p[1] + (r() - 0.5) * 0.16;
        const s = 0.022 + r() * 0.026;
        fillPoly(ctx, [[x - s, y], [x, y - s * 0.7], [x + s * 0.8, y + s * 0.1], [x - s * 0.1, y + s * 0.6]],
          metal === 'gold' ? '#FFD24A' : '#E4EEFF');
      }
    }
  }

  // Glossy highlight.
  const lift = geo.kind === 'meteor' ? -0.08 : 0;
  ctx.fillStyle = 'rgba(255,252,240,0.5)';
  ctx.beginPath();
  ctx.ellipse(-0.46, -0.5 + lift, 0.21, 0.105, -0.66, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.ellipse(-0.5, -0.53 + lift, 0.09, 0.045, -0.66, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-0.66, -0.32 + lift, 0.028, 0, TAU);
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  tracePath(ctx, geo);
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw * 1.18;
  ctx.stroke();

  if (geo.kind === 'sandstone') moss(ctx, geo, r, lw);
  if (geo.kind === 'frost') snowCap(ctx, geo, r, lw);
  if (geo.kind === 'slate') {
    for (const [x, y, a, s] of [[0.66, 0.5, -0.5, 1], [0.75, 0.55, 0.2, 0.75], [0.57, 0.56, -1.0, 0.65]] as const) {
      miniPoint(ctx, x, y, a, 0.24 * s, 0.058 * s + 0.012, '#B23BE8', '#F6CBFF', lw * 0.65);
    }
  }
  for (const s of geo.spikes) if (s.front) frostSpike(ctx, s, lw * 0.8);
}
