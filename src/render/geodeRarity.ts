/**
 * The four rarity dressings worn on top of any tier. Each adds its own shapes, not just a tint,
 * so a geode's rarity reads at a glance:
 * Rare: sapphire seams and a few blue tips. Epic: violet clusters and runes.
 * Mythic: gold filigree, a prismatic crown, orbiting shards and rays.
 */
import type { Rarity } from '../shared/types';
import { INK } from '../shared/theme';
import {
  TAU, type Ctx, type Pt, type RGB, alpha, clamp, fillPoly, glint, glow, hsl, orb, rng, strokeLine, tracePoly,
} from './geodeUtil';
import { type Geometry, metalVein, rimPoint, shard, strokeFlow, tracePath, wander, wedge } from './geodeShell';

interface Cluster {
  /** Screen angle from the geode centre, degrees. */
  deg: number;
  /** How far out toward the rim the base sits. */
  at: number;
  /** Longest point, in radii. */
  len: number;
  /** Which way it grows, degrees. */
  lean: number;
  points: number;
  front: boolean;
}

export interface Dressing {
  rarity: Rarity;
  clusters: Cluster[];
  /** Luminous seams across the face. */
  seams: Pt[][];
  /** Places that twinkle. */
  glints: Pt[];
}

export interface Tone {
  body: string;
  pale: string;
  glow: RGB;
  rim: string;
}

export const TONES: Record<Exclude<Rarity, 'COMMON'>, Tone> = {
  RARE: { body: '#1479F5', pale: '#A6E6FF', glow: [52, 164, 255], rim: '#63C8FF' },
  EPIC: { body: '#9122EE', pale: '#F2B6FF', glow: [190, 72, 255], rim: '#DC86FF' },
  MYTHIC: { body: '#FFB020', pale: '#FFF3B8', glow: [255, 186, 46], rim: '#FFD454' },
};

/** Prism hues used by everything mythic. */
export const PRISM: Array<[string, string]> = [
  ['#12C4E8', '#C8FBFF'], ['#F0409A', '#FFD0E8'], ['#FF9A12', '#FFF0B0'], ['#1FCB72', '#CCFFE0'], ['#8B4CF6', '#E6D4FF'],
];

const toward = (from: Pt, to: Pt): number => Math.atan2(to[1] - from[1], to[0] - from[0]);

export function buildDressing(geo: Geometry, seed: number, rarity: Rarity): Dressing {
  const r = rng(seed ^ 0x7a51);
  const flip = r() < 0.5;
  const j = (v: number): number => v + (r() - 0.5) * 10;
  // Mirror the layout on half of the seeds.
  const c = (deg: number, at: number, len: number, lean: number, points: number, front: boolean): Cluster => {
    const d = j(deg);
    const l = j(lean);
    return { deg: flip ? 180 - d : d, at, len, lean: flip ? 180 - l : l, points, front };
  };
  let clusters: Cluster[] = [];
  if (rarity === 'RARE') {
    clusters = [c(-40, 0.88, 0.5, -46, 3, true), c(-136, 0.9, 0.42, -132, 3, false), c(154, 0.86, 0.38, 166, 3, true)];
  } else if (rarity === 'EPIC') {
    clusters = [c(-42, 0.74, 0.66, -50, 6, true), c(-132, 0.9, 0.5, -122, 4, false), c(150, 0.78, 0.5, 178, 5, true), c(28, 0.92, 0.34, 14, 3, false)];
  }
  const seams: Pt[][] = [];
  const glints: Pt[] = [];
  const hub: Pt = [(r() - 0.5) * 0.14 - 0.04, -0.02 + (r() - 0.5) * 0.1];
  if (rarity === 'RARE') {
    // Two long mineral veins running right across the stone, each with a side branch.
    const vein = (from: number, to: number, steps: number): Pt[] => {
      const p = rimPoint(geo, flip ? 180 - from : from, 0.96);
      const q = rimPoint(geo, flip ? 180 - to : to, 0.96);
      const line = wander(r, p[0], p[1], toward(p, q), steps, Math.hypot(q[0] - p[0], q[1] - p[1]) / steps, 0.55);
      line[line.length - 1] = q;
      return line;
    };
    const upper = vein(-138, -12, 7);
    const lower = vein(158, 38, 7);
    seams.push(upper, lower);
    for (const [line, turn] of [[upper, 1.9], [lower, -1.3]] as const) {
      const at = line[3]!;
      seams.push(wander(r, at[0], at[1], flip ? Math.PI - turn : turn, 3, 0.13, 0.6));
    }
  } else if (rarity === 'EPIC') {
    // Cracks run from each cluster into the rune at the heart of the stone.
    const ends = clusters.map((k) => rimPoint(geo, k.deg, k.at * 0.96));
    ends.push(rimPoint(geo, flip ? 130 : 50, 0.97));
    for (const end of ends) {
      const start: Pt = [hub[0] + Math.cos(toward(hub, end)) * 0.27, hub[1] + Math.sin(toward(hub, end)) * 0.27];
      const len = Math.hypot(end[0] - start[0], end[1] - start[1]);
      seams.push(wander(r, start[0], start[1], toward(start, end), 5, len / 5, 0.55));
    }
  }
  if (rarity === 'RARE' || rarity === 'EPIC') {
    for (const k of clusters) {
      const [x, y] = rimPoint(geo, k.deg, k.at);
      const a = (k.lean * Math.PI) / 180;
      glints.push([x + Math.cos(a) * k.len * 0.82, y + Math.sin(a) * k.len * 0.82]);
    }
  }
  if (rarity === 'EPIC') glints.push(hub);
  if (rarity === 'MYTHIC') {
    glints.push([0, -0.04], rimPoint(geo, -90, 1.34), rimPoint(geo, -130, 1.2), rimPoint(geo, -50, 1.2), rimPoint(geo, 200, 0.9), rimPoint(geo, -20, 0.9));
  }
  return { rarity, clusters, seams, glints };
}

/** A fan of points: small ones first so the tall central one sits on top. */
function cluster(ctx: Ctx, geo: Geometry, k: Cluster, body: string, pale: string, lw: number): void {
  const [x, y] = rimPoint(geo, k.deg, k.at);
  const a = (k.lean * Math.PI) / 180;
  const up = a + Math.PI / 2;
  const order: Array<[number, number, number]> = k.points >= 6
    ? [[-1.0, 0.5, -1], [1.02, 0.52, 1], [-0.56, 0.74, -0.6], [0.6, 0.7, 0.62], [0, 1, 0], [0.24, 0.46, 0.3]]
    : k.points === 5
      ? [[-0.96, 0.54, -1], [0.98, 0.5, 1], [-0.46, 0.76, -0.55], [0.52, 0.66, 0.6], [0, 1, 0]]
      : k.points === 4
        ? [[-0.8, 0.6, -0.8], [0.84, 0.58, 0.85], [0, 1, 0], [0.3, 0.5, 0.35]]
        : [[-0.7, 0.62, -0.7], [0.72, 0.6, 0.75], [0, 1, 0]];
  const across: Pt = [Math.cos(up), Math.sin(up)];
  for (const [turn, size, shift] of order) {
    const len = k.len * size;
    shard(
      ctx, x + across[0] * shift * k.len * 0.2, y + across[1] * shift * k.len * 0.2, up + turn * 0.62,
      len, len * 0.17 + 0.025, body, pale, lw,
    );
  }
}

/** Broken stone around the base of a cluster that has forced its way out. */
function breach(ctx: Ctx, geo: Geometry, k: Cluster, t: Tone, r: () => number, lw: number): void {
  const [x, y] = rimPoint(geo, k.deg, k.at * 0.94);
  const size = k.len * 0.42;
  const pts: Pt[] = Array.from({ length: 11 }, (_, i) => {
    const a = (i / 11) * TAU;
    const d = size * (i % 2 ? 0.62 : 1) * (0.8 + r() * 0.45);
    return [x + Math.cos(a) * d, y + Math.sin(a) * d * 0.86] as Pt;
  });
  glow(ctx, x, y, size * 2, t.glow, 0.85);
  fillPoly(ctx, pts, '#1A0830');
  glow(ctx, x, y, size * 0.95, t.glow, 0.9);
  ctx.beginPath();
  tracePoly(ctx, pts);
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw * 0.8;
  ctx.stroke();
  ctx.save();
  ctx.translate(0, lw * 0.55);
  ctx.beginPath();
  tracePoly(ctx, pts);
  ctx.strokeStyle = alpha(t.pale, 0.55);
  ctx.lineWidth = lw * 0.35;
  ctx.stroke();
  ctx.restore();
}

function seamLine(ctx: Ctx, pts: Pt[], t: Tone, w: number): void {
  strokeLine(ctx, pts, alpha(t.body, 0.3), w * 3.6);
  wedge(ctx, pts, w * 2.3, w * 0.8, '#140826');
  wedge(ctx, pts, w * 1.6, w * 0.45, t.rim);
  wedge(ctx, pts, w * 0.62, w * 0.12, '#FFFFFF');
}

/** Runic ring and glyphs, centred where the seams meet. */
function runes(ctx: Ctx, x: number, y: number, stroke: string, core: string, seed: number, w: number): void {
  const draw = (col: string, width: number): void => {
    const rr = rng(seed ^ 0x51);
    ctx.strokeStyle = col;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(x, y, 0.255, 0, TAU);
    ctx.moveTo(x + 0.175, y);
    ctx.arc(x, y, 0.175, 0, TAU);
    // Six little glyphs between the two rings.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.26;
      const at = (d: number, off: number): Pt => [x + Math.cos(a + off) * d, y + Math.sin(a + off) * d];
      ctx.moveTo(...at(0.19, -0.1));
      ctx.lineTo(...at(0.238, rr() * 0.2 - 0.1));
      ctx.lineTo(...at(0.19 + rr() * 0.04, 0.14));
    }
    // A diamond sigil at the centre.
    ctx.moveTo(x, y - 0.14);
    ctx.lineTo(x + 0.085, y);
    ctx.lineTo(x, y + 0.14);
    ctx.lineTo(x - 0.085, y);
    ctx.closePath();
    ctx.moveTo(x - 0.05, y);
    ctx.lineTo(x + 0.05, y);
    ctx.stroke();
  };
  draw(stroke, w * 2.2);
  draw(core, w * 0.75);
}

// ---------- Mythic ----------
function prismCrown(ctx: Ctx, geo: Geometry, lw: number): void {
  const spires: Array<[number, number, number]> = [
    // angle, length, hue
    [-148, 0.36, 0], [-32, 0.36, 1], [-124, 0.47, 4], [-56, 0.47, 3], [-106, 0.49, 1], [-74, 0.49, 0], [-90, 0.62, 2],
    [176, 0.36, 3], [4, 0.36, 4],
  ];
  for (const [deg, len, hue] of spires) {
    const [x, y] = rimPoint(geo, deg, 0.86);
    const [body, pale] = PRISM[hue]!;
    shard(ctx, x, y, (deg * Math.PI) / 180 + Math.PI / 2, len, len * 0.15 + 0.035, body, pale, lw);
  }
}

/** A curl of wire: a spiral ending. */
function curl(x: number, y: number, size: number, start: number, dir: 1 | -1): Pt[] {
  return Array.from({ length: 14 }, (_, i) => {
    const t = i / 13;
    const a = start + dir * t * 4.6;
    const d = size * (1 - t * 0.72);
    return [x + Math.cos(a) * d - Math.cos(start) * size, y + Math.sin(a) * d - Math.sin(start) * size] as Pt;
  });
}

function node(ctx: Ctx, x: number, y: number, s: number, hue: number, lw: number): void {
  const [body, pale] = PRISM[hue % PRISM.length]!;
  ctx.beginPath();
  ctx.arc(x, y, s * 1.55, 0, TAU);
  ctx.fillStyle = '#FFCB34';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw * 0.6;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, s, 0, TAU);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x - s * 0.3, y - s * 0.32, s * 0.42, 0, TAU);
  ctx.fillStyle = pale;
  ctx.fill();
}

/** Gold cage wrapped round the stone. */
function filigree(ctx: Ctx, lw: number, metal: 'gold' | 'silver'): void {
  const bands: Pt[][] = [
    // Upper and lower girdles, then two ribs.
    [[-1.1, -0.34], [-0.55, -0.2], [0, -0.42], [0.55, -0.2], [1.1, -0.34]],
    [[-1.1, 0.32], [-0.55, 0.3], [0, 0.56], [0.55, 0.3], [1.1, 0.32]],
    [[-0.4, -1.0], [-0.62, -0.45], [-0.6, 0.2], [-0.44, 0.9]],
    [[0.4, -1.0], [0.62, -0.45], [0.6, 0.2], [0.44, 0.9]],
  ];
  for (const b of bands) metalVein(ctx, b, 0.048, metal);
  const curls: Array<[number, number, number, number, 1 | -1]> = [
    [-0.57, -0.24, 0.17, 3.6, 1], [0.57, -0.24, 0.17, -0.45, -1],
    [-0.58, 0.31, 0.16, 2.6, -1], [0.58, 0.31, 0.16, 0.55, 1],
    [0, -0.42, 0.13, 3.9, 1], [0, -0.42, 0.13, -0.75, -1], [0, 0.56, 0.12, 2.4, -1], [0, 0.56, 0.12, 0.75, 1],
  ];
  for (const [x, y, s, a, d] of curls) metalVein(ctx, curl(x, y, s, a, d), 0.022, metal);
  node(ctx, -0.59, -0.23, 0.052, 0, lw);
  node(ctx, 0.59, -0.23, 0.052, 1, lw);
  node(ctx, -0.57, 0.31, 0.046, 3, lw);
  node(ctx, 0.57, 0.31, 0.046, 4, lw);
  node(ctx, 0, 0.54, 0.05, 2, lw);
}

/** The great jewel on a mythic geode's face: a brilliant cut in every colour. */
function sovereign(ctx: Ctx, x: number, y: number, s: number, lw: number): void {
  const oct = (k: number, turn = 0): Pt[] => Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * TAU + turn - Math.PI / 2;
    return [x + Math.cos(a) * s * k, y + Math.sin(a) * s * k * 1.1] as Pt;
  });
  glow(ctx, x, y, s * 2.3, [255, 214, 90], 0.75);
  // Sunburst setting.
  const star: Pt[] = Array.from({ length: 32 }, (_, i) => {
    const a = (i / 32) * TAU;
    const d = s * (i % 2 ? 1.34 : i % 4 ? 1.62 : 1.92);
    return [x + Math.cos(a) * d, y + Math.sin(a) * d * 1.05] as Pt;
  });
  const gold = ctx.createLinearGradient(x - s * 1.5, y - s * 1.6, x + s * 1.5, y + s * 1.6);
  gold.addColorStop(0, '#FFF8C0');
  gold.addColorStop(0.4, '#FFC52E');
  gold.addColorStop(0.7, '#C97C08');
  gold.addColorStop(1, '#FFD84A');
  fillPoly(ctx, star, gold);
  ctx.beginPath();
  tracePoly(ctx, star);
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw * 0.75;
  ctx.stroke();
  fillPoly(ctx, oct(1.16), '#2A0F40');
  const outer = oct(1.02);
  const table = oct(0.52, TAU / 16);
  for (let i = 0; i < 8; i++) {
    const a = outer[i]!;
    const b = outer[(i + 1) % 8]!;
    const t = table[i]!;
    const prev = table[(i + 7) % 8]!;
    fillPoly(ctx, [a, b, t], PRISM[i % 5]![0]);
    fillPoly(ctx, [a, prev, t], PRISM[(i + 2) % 5]![1]);
  }
  const face = ctx.createLinearGradient(x - s * 0.5, y - s * 0.5, x + s * 0.5, y + s * 0.5);
  face.addColorStop(0, '#FFFFFF');
  face.addColorStop(0.35, '#FFE9F6');
  face.addColorStop(0.65, '#B8F4FF');
  face.addColorStop(1, '#C9A8FF');
  fillPoly(ctx, table, face);
  ctx.beginPath();
  tracePoly(ctx, outer);
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw * 0.6;
  ctx.stroke();
  glint(ctx, x - s * 0.34, y - s * 0.4, s * 0.8, '#FFFFFF', 1);
}

// ---------- Static layers ----------
/** Everything that stands behind the rock. */
export function paintRarityBack(ctx: Ctx, geo: Geometry, d: Dressing, lw: number): void {
  if (d.rarity === 'COMMON') return;
  if (d.rarity === 'MYTHIC') {
    prismCrown(ctx, geo, lw * 0.95);
    return;
  }
  const t = TONES[d.rarity];
  for (const k of d.clusters) if (!k.front) cluster(ctx, geo, k, t.body, t.pale, lw);
}

/** Seams, runes and filigree on the surface, plus the coloured rim light. Silhouette clipped. */
export function paintRarityFace(ctx: Ctx, geo: Geometry, d: Dressing, seed: number, lw: number, golden: boolean): void {
  if (d.rarity === 'COMMON') return;
  const t = TONES[d.rarity];
  // Rim light in the rarity's colour: the quickest tell of all.
  for (const [width, a] of [[0.24, 0.13], [0.13, 0.26], [0.062, 0.9]] as const) {
    ctx.beginPath();
    tracePath(ctx, geo);
    ctx.strokeStyle = alpha(t.rim, golden ? a * 0.55 : a);
    ctx.lineWidth = width;
    ctx.stroke();
  }
  if (d.rarity === 'MYTHIC') {
    filigree(ctx, lw, golden ? 'silver' : 'gold');
    return;
  }
  for (const s of d.seams) seamLine(ctx, s, t, d.rarity === 'EPIC' ? 0.032 : 0.042);
  if (d.rarity === 'EPIC') {
    const c = d.glints[d.glints.length - 1]!;
    glow(ctx, c[0], c[1], 0.48, t.glow, 0.75);
    ctx.fillStyle = 'rgba(20,6,40,0.75)';
    ctx.beginPath();
    ctx.arc(c[0], c[1], 0.27, 0, TAU);
    ctx.fill();
    glow(ctx, c[0], c[1], 0.22, t.glow, 0.85);
    runes(ctx, c[0], c[1], t.rim, '#FFF0FF', seed, 0.02);
  }
}

/** Everything that stands in front of the rock. */
export function paintRarityFront(ctx: Ctx, geo: Geometry, d: Dressing, seed: number, lw: number): void {
  if (d.rarity === 'COMMON') return;
  if (d.rarity === 'MYTHIC') {
    sovereign(ctx, 0, 0.02, 0.145, lw);
    for (const [deg, len, hue] of [[140, 0.3, 1], [40, 0.27, 0]] as const) {
      const [x, y] = rimPoint(geo, deg, 0.9);
      const [body, pale] = PRISM[hue]!;
      const side = Math.sign(Math.cos((deg * Math.PI) / 180));
      shard(ctx, x, y, side * 0.7, len, len * 0.2, body, pale, lw * 0.85);
      shard(ctx, x, y, side * 0.15, len * 0.7, len * 0.15, body, pale, lw * 0.85);
    }
    return;
  }
  const t = TONES[d.rarity];
  const r = rng(seed ^ 0xb4ea);
  for (const k of d.clusters) {
    if (!k.front) continue;
    if (d.rarity === 'EPIC') breach(ctx, geo, k, t, r, lw);
    cluster(ctx, geo, k, t.body, t.pale, lw);
  }
}

/** Only the parts that give off light, blurred a little; pulsed over the shell each frame. */
export function paintRarityGlow(ctx: Ctx, geo: Geometry, d: Dressing, seed: number): void {
  if (d.rarity === 'COMMON') return;
  const t = TONES[d.rarity];
  ctx.save();
  ctx.beginPath();
  tracePath(ctx, geo);
  ctx.clip();
  if (d.rarity === 'MYTHIC') {
    glow(ctx, 0, 0, 0.6, [255, 236, 170], 0.75);
    for (const y of [-0.3, 0.42]) strokeFlow(ctx, [[-1.1, y], [-0.55, y + 0.12], [0, y - 0.1], [0.55, y + 0.12], [1.1, y]], 'rgba(255,214,90,0.4)', 0.13);
  } else {
    for (const s of d.seams) {
      strokeLine(ctx, s, alpha(t.body, 0.35), 0.17);
      strokeLine(ctx, s, alpha(t.pale, 0.55), 0.075);
      strokeLine(ctx, s, '#FFFFFF', 0.02);
    }
    if (d.rarity === 'EPIC') {
      const c = d.glints[d.glints.length - 1]!;
      glow(ctx, c[0], c[1], 0.44, t.glow, 0.6);
      runes(ctx, c[0], c[1], alpha(t.pale, 0.45), '#FFFFFF', seed, 0.026);
    }
  }
  ctx.restore();
  for (const k of d.clusters) {
    const [x, y] = rimPoint(geo, k.deg, k.at);
    const a = (k.lean * Math.PI) / 180;
    glow(ctx, x + Math.cos(a) * k.len * 0.45, y + Math.sin(a) * k.len * 0.45, k.len * 0.62, t.glow, 0.5);
  }
}

// ---------- Live motion (unit space, geode centred on the origin) ----------
function flake(ctx: Ctx, x: number, y: number, s: number, spin: number, body: string, pale: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin);
  fillPoly(ctx, [[0, -s * 1.6], [-s * 0.72, -s * 0.2], [0, s * 1.3]], pale);
  fillPoly(ctx, [[0, -s * 1.6], [s * 0.72, -s * 0.2], [0, s * 1.3]], body);
  ctx.beginPath();
  tracePoly(ctx, [[0, -s * 1.6], [s * 0.72, -s * 0.2], [0, s * 1.3], [-s * 0.72, -s * 0.2]]);
  ctx.strokeStyle = INK;
  ctx.lineWidth = s * 0.24;
  ctx.stroke();
  ctx.restore();
}

/** Shards circling a mythic geode. `front` picks the half of the orbit to draw. */
export function mythicOrbit(ctx: Ctx, time: number, front: boolean): void {
  for (let i = 0; i < 5; i++) {
    const a = time * 0.85 + (i * TAU) / 5;
    const s = Math.sin(a);
    if (s >= 0 !== front) continue;
    const x = Math.cos(a) * 1.24;
    const y = 0.04 + s * 0.3 - Math.cos(a) * 0.16;
    const size = 0.092 * (1 + s * 0.22);
    const [body, pale] = PRISM[i]!;
    orb(ctx, x, y, size * 2.4, [255, 225, 150], 0.55);
    flake(ctx, x, y, size, Math.sin(time * 1.7 + i * 2) * 0.35, body, pale);
  }
}

/** Twinkles and sparks in front of a dressed geode. */
export function rarityLive(ctx: Ctx, d: Dressing, time: number, calm: boolean): void {
  if (d.rarity === 'COMMON') return;
  const mythic = d.rarity === 'MYTHIC';
  d.glints.forEach(([x, y], i) => {
    const a = clamp(Math.sin(time * 2.3 + i * 2.2) * 1.7 - 0.6);
    if (a <= 0) return;
    glint(ctx, x, y, (mythic ? 0.17 : 0.13) * (0.5 + a * 0.6), mythic && i % 2 ? hsl(time * 90 + i * 60, 100, 84) : '#FFFFFF', a);
  });
  if (calm) return;
  if (d.rarity === 'EPIC') {
    for (let i = 0; i < 7; i++) {
      const phase = (time * (0.2 + (i % 3) * 0.06) + i * 0.143) % 1;
      const x = (i % 2 ? 1 : -1) * (0.45 + ((i * 37) % 7) * 0.1) + Math.sin(time * 1.4 + i) * 0.07;
      const y = 0.6 - phase * 1.6;
      const a = Math.sin(phase * Math.PI);
      orb(ctx, x, y, 0.11, TONES.EPIC.glow, a * 0.8);
      glint(ctx, x, y, 0.05 + (i % 3) * 0.012, '#FFE9FF', a);
    }
  } else if (mythic) {
    mythicOrbit(ctx, time, true);
  }
}
