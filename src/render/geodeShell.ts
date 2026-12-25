/**
 * Geode shapes and materials. The pictures are pre-rendered (art/geodes.py); this holds what the
 * live effects need: the silhouette of each place's stone and where it cracks. Canvas units are
 * radii with the geode centre at (0,0), resting on y = 0.82.
 */
import type { Silhouette } from '../shared/types';
import { TAU, type Ctx, type Pt, type RGB, fillPoly, rng, tracePoly } from './geodeUtil';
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
  pebble: { deep: '#3B4268', base: '#8D95A8', light: '#C3C9D4', hi: '#FCF6E9', energy: '#BFE8FF' },
  cobble: { deep: '#121830', base: '#3E4A63', light: '#6F809B', hi: '#CBD8EA', energy: '#FFB020' },
  sandstone: { deep: '#65250F', base: '#C46A22', light: '#F0A344', hi: '#FFE5A8', energy: '#3EF0A8' },
  slate: { deep: '#140A27', base: '#3E2B5A', light: '#6C5196', hi: '#CDB2F2', energy: '#E070FF' },
  frost: { deep: '#122650', base: '#3F6C9F', light: '#85BEE2', hi: '#F4FDFF', energy: '#00E5FF' },
  obsidian: { deep: '#06040A', base: '#1C1528', light: '#46375C', hi: '#D9C8F8', energy: '#FF7A1F' },
  royal: { deep: '#161010', base: '#423634', light: '#7A6860', hi: '#F4E5C8', energy: '#FFD640' },
  meteor: { deep: '#080521', base: '#261E5E', light: '#5843A8', hi: '#D6C6FF', energy: '#C07CFF' },
  coral: { deep: '#053A46', base: '#0E7C88', light: '#45CFC4', hi: '#D8FFF4', energy: '#FF7A66' },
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

export const tracePath = (ctx: Ctx, geo: Geometry): void => tracePoly(ctx, geo.outline);

export function buildGeometry(kind: Silhouette, tier: number, seed: number): Geometry {
  const r = rng(seed ^ 0x9e3779b9);
  const rendered = META.outline[String(tier)];
  const outline: Pt[] = rendered
    ? pairs(rendered)
    : Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * TAU;
      return [Math.cos(a) * 0.9, Math.min(FLOOR, 0.06 + Math.sin(a) * 0.8)] as Pt;
    });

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
