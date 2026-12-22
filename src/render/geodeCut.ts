/** The cut face of an opened half: rind, layered agate and a glowing crystal cavern. Plus the burst cluster. */
import type { CrystalDef, Rarity } from '../shared/types';
import { INK } from '../shared/theme';
import {
  TAU, type Ctx, type Pt, alpha, css, fillPoly, glint, glow, mix, mixRgb, rgb, rng, strokeLine, tracePoly, traceSmooth,
} from './geodeUtil';
import { type Geometry, type Material, shard } from './geodeShell';
import { PRISM, TONES } from './geodeRarity';

/** Where the cavity sits inside the cross-section, as a fraction of the outline. */
export const CAVITY = 0.57;

/** Resample a closed polygon to n points evenly spaced along its length. */
function resample(pts: Pt[], n: number): Pt[] {
  const lens: number[] = [];
  let total = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    lens.push(l);
    total += l;
  }
  const out: Pt[] = [];
  let seg = 0;
  let acc = 0;
  for (let i = 0; i < n; i++) {
    const d = (i / n) * total;
    while (acc + lens[seg]! < d && seg < pts.length - 1) {
      acc += lens[seg]!;
      seg++;
    }
    const a = pts[seg]!;
    const b = pts[(seg + 1) % pts.length]!;
    const t = lens[seg]! ? (d - acc) / lens[seg]! : 0;
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}

/**
 * Paint a cut face centred on the origin. sx/sy squash the cross-section into perspective and
 * `side` (-1 left, 1 right) mirrors it so the two halves match like an opened geode.
 */
export function paintCutFace(
  ctx: Ctx, geo: Geometry, crystal: CrystalDef, stars: number, seed: number,
  sx: number, sy: number, lw: number, side: -1 | 1, miss: boolean, mat: Material, rarity: Rarity,
): void {
  const r = rng(seed ^ 0xa9a7e);
  const m = side === -1 ? 1 : -1;
  const map = ([x, y]: Pt): Pt => [x * m * sx, y * sy];
  const rim = geo.cut.map(map);
  const dense = resample(geo.cut, 44);

  const ring = (k: number, wave: number, phase: number): Pt[] => dense.map(([x, y], i) => {
    const w = 1 + wave * (Math.sin((i / dense.length) * TAU * 5 + phase) * 0.7 + Math.sin((i / dense.length) * TAU * 11 + phase * 2.3) * 0.4);
    return map([x * k * w, y * k * w + (1 - k) * 0.05]);
  });
  const fillRing = (pts: Pt[], fill: string | CanvasGradient, line?: string, width = 0.012): void => {
    ctx.beginPath();
    traceSmooth(ctx, pts);
    ctx.fillStyle = fill;
    ctx.fill();
    if (line) {
      ctx.strokeStyle = line;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  };

  // Outer rind of rough shell.
  const rind = ctx.createLinearGradient(-sx, -sy, sx, sy);
  rind.addColorStop(0, mat.light);
  rind.addColorStop(0.45, mat.base);
  rind.addColorStop(1, mat.deep);
  ctx.beginPath();
  if (geo.smooth) traceSmooth(ctx, rim);
  else tracePoly(ctx, rim);
  ctx.fillStyle = rind;
  ctx.fill();
  ctx.save();
  ctx.clip();

  for (let i = 0; i < 30; i++) {
    const p = dense[(r() * dense.length) | 0]!;
    const q = map([p[0] * (0.92 + r() * 0.07), p[1] * (0.92 + r() * 0.07)]);
    ctx.fillStyle = r() < 0.5 ? css(rgb(mat.deep), 0.6) : css(rgb(mat.hi), 0.55);
    ctx.beginPath();
    ctx.arc(q[0], q[1], 0.008 + r() * 0.016, 0, TAU);
    ctx.fill();
  }

  const stone = mix(mat.hi, '#FFF4DC', 0.6);
  fillRing(ring(0.875, 0.012, r() * TAU), stone, INK, lw * 0.5);
  // The stone wears its rarity inside too.
  if (rarity !== 'COMMON') {
    const t = TONES[rarity];
    fillRing(ring(0.852, 0.014, r() * TAU), rarity === 'MYTHIC' ? '#FFC52E' : t.body, t.pale, 0.012);
  }
  // Agate: many thin, uneven layers, alternating milky, deep and vivid.
  const c1 = crystal.color;
  const c2 = crystal.color2;
  const layers: Array<[number, string, string?]> = [
    [0.822, mix(mat.light, '#F6E3BC', 0.55), 'rgba(110,70,60,0.45)'],
    [0.8, mix(c1, '#22103C', 0.5)],
    [0.778, mix(c2, '#FFFFFF', 0.35), 'rgba(255,255,255,0.8)'],
    [0.754, mix(c1, c2, 0.3)],
    [0.738, mix(c1, '#22103C', 0.28)],
    [0.714, c1, alpha(c2, 0.9)],
    [0.692, mix(c2, c1, 0.4)],
    [0.672, '#FFF8EA'],
    [0.652, mix(c1, '#FFFFFF', 0.18), 'rgba(40,16,56,0.4)'],
    [0.63, mix(c1, '#22103C', 0.35)],
    [0.605, mix(c2, '#FFFFFF', 0.45), 'rgba(255,255,255,0.75)'],
  ];
  layers.forEach(([k, fill, line], i) => fillRing(ring(k, 0.016 + (i % 3) * 0.012 + i * 0.0016, r() * TAU), fill, line));
  // Fine growth lines and a few inclusions in the bands.
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    traceSmooth(ctx, ring(0.625 + i * 0.052, 0.03, r() * TAU));
    ctx.strokeStyle = i % 2 ? 'rgba(255,255,255,0.4)' : 'rgba(34,16,60,0.3)';
    ctx.lineWidth = 0.007;
    ctx.stroke();
  }

  // Cavity: dark at the walls, light welling up from inside.
  const hollow = ring(CAVITY, 0.035, 1.7);
  const cav = ctx.createRadialGradient(0, 0.16 * sy, 0.02, 0, 0.06 * sy, sx * 0.72);
  cav.addColorStop(0, mix(crystal.color2, crystal.color, 0.35));
  cav.addColorStop(0.34, mix(crystal.color, '#1C0A34', 0.34));
  cav.addColorStop(0.72, mix(crystal.color, '#1C0A34', 0.72));
  cav.addColorStop(1, mix(crystal.color, '#10061F', 0.88));
  fillRing(hollow, cav, INK, lw * 0.6);

  // Druzy lining: a carpet of little pyramid tips, then proper points growing from the walls.
  const hy = (1 - CAVITY) * 0.05 * sy;
  const n = dense.length;
  const wall = (i: number, depth: number): Pt => {
    const p = hollow[((i % n) + n) % n]!;
    return [p[0] * (1 - depth), hy + (p[1] - hy) * (1 - depth)];
  };
  const body = rgb(crystal.color);
  const pale = mixRgb(rgb(crystal.color2), [255, 255, 255], 0.3);
  const night = rgb('#1C0A34');
  const head = ([x, y]: Pt, s: number, dim: number): void => {
    const sides = 5 + ((r() * 2) | 0);
    const rot = r() * TAU;
    const pts: Pt[] = [];
    for (let j = 0; j < sides; j++) {
      const a = rot + (j / sides) * TAU;
      const d = s * (0.78 + r() * 0.5);
      pts.push([x + Math.cos(a) * d, y + Math.sin(a) * d]);
    }
    const apex: Pt = [x - s * 0.18, y - s * 0.22];
    for (let j = 0; j < sides; j++) {
      const a = pts[j]!;
      const b = pts[(j + 1) % sides]!;
      const lit = -((a[0] + b[0]) / 2 - x) * 0.6 - ((a[1] + b[1]) / 2 - y) * 0.8;
      const k = lit / s;
      const col = k > 0 ? mixRgb(body, pale, k) : mixRgb(body, night, -k * 0.7);
      fillPoly(ctx, [apex, a, b], css(mixRgb(col, night, dim)));
    }
    ctx.beginPath();
    tracePoly(ctx, pts);
    ctx.strokeStyle = css(night, 0.75);
    ctx.lineWidth = lw * 0.22;
    ctx.stroke();
  };
  const rows: Array<[number, number, number, number]> = stars >= 2
    ? [[24, 0.3, 0.036, 0.42], [30, 0.13, 0.047, 0.18], [34, 0.0, 0.056, 0]]
    : [[22, 0.16, 0.042, 0.34], [28, 0.0, 0.054, 0]];
  for (const [count, depth, size, dim] of rows) {
    for (let i = 0; i < count; i++) {
      head(wall(Math.round(((i + r() * 0.5) / count) * n), depth + r() * 0.07), size * (0.75 + r() * 0.55), dim);
    }
  }
  const lit = css(pale);
  const cluster = (at: number, len: number, spread: number): void => {
    const p = wall(at, 0.06);
    const toward = Math.atan2(hy - p[1], -p[0] * 1.6) + Math.PI / 2;
    for (const [turn, k] of [[-spread * 1.7, 0.45], [spread * 1.6, 0.5], [-spread, 0.7], [spread, 0.78], [0, 1]] as const) {
      shard(ctx, p[0], p[1], toward + turn + (r() - 0.5) * 0.2, len * k * 1.12, len * 0.19 * (0.55 + k * 0.45), crystal.color, lit, lw * 0.4);
    }
  };
  // Index 22 of 44 is the floor of the cavity.
  cluster(22, 0.26, 0.55);
  cluster(side === -1 ? 30 : 14, 0.2, 0.5);
  cluster(side === -1 ? 11 : 33, 0.17, 0.5);
  if (stars >= 2 || rarity !== 'COMMON') cluster(side === -1 ? 39 : 5, 0.15, 0.5);
  if (rarity === 'EPIC' || rarity === 'MYTHIC') {
    cluster(side === -1 ? 25 : 19, 0.2, 0.5);
    cluster(side === -1 ? 3 : 41, 0.14, 0.5);
  }
  if (rarity === 'MYTHIC') {
    for (let i = 0; i < 6; i++) {
      const p = wall((i * 7 + 3) % 44, 0.1);
      glow(ctx, p[0], p[1], 0.14, rgb(PRISM[i % 5]![0]), 0.75);
    }
  }
  glow(ctx, 0, 0.02 * sy, sx * 0.34, rgb(crystal.color2), 0.34, sx * 0.5);
  for (let i = 0; i < (stars >= 2 ? 9 : 5); i++) {
    const p = wall((r() * n) | 0, r() * 0.3);
    glint(ctx, p[0], p[1], 0.022 + r() * 0.026, '#FFFFFF', 0.95);
  }

  if (stars >= 2) {
    // Brighter inner rim.
    for (const [w, a] of [[0.075, 0.25], [0.028, 0.85]] as const) {
      ctx.beginPath();
      traceSmooth(ctx, ring(CAVITY + 0.03, 0.035, 1.7));
      ctx.strokeStyle = css(mixRgb(rgb(crystal.color2), [255, 255, 255], 0.5), a);
      ctx.lineWidth = w;
      ctx.stroke();
    }
  }
  if (stars >= 4 || rarity === 'MYTHIC') {
    ctx.beginPath();
    traceSmooth(ctx, ring(0.875, 0.012, 0.4));
    ctx.strokeStyle = '#FFC52E';
    ctx.lineWidth = 0.03;
    ctx.stroke();
  }

  // Polished sheen across the slice.
  fillPoly(ctx, [[-sx * 1.1, -sy * 0.18], [sx * 0.2, -sy * 1.1], [sx * 0.62, -sy * 1.1], [-sx * 1.1, sy * 0.14]], 'rgba(255,255,255,0.2)');
  fillPoly(ctx, [[-sx * 1.1, sy * 0.26], [sx * 0.86, -sy * 1.1], [sx * 0.98, -sy * 1.1], [-sx * 1.1, sy * 0.36]], 'rgba(255,255,255,0.16)');

  if (miss) {
    ctx.fillStyle = 'rgba(34,22,46,0.3)';
    ctx.fillRect(-1.3, -1.3, 2.6, 2.6);
    // A ragged chip knocked out of the edge, with cracks running from it.
    const chip = dense[side === -1 ? 36 : 8]!;
    const c = map(chip);
    const inward: Pt = [c[0] * 0.62, c[1] * 0.62];
    const notch: Pt[] = [
      [c[0] * 1.14 - 0.1, c[1] * 1.14 - 0.08], [c[0] * 1.2 + 0.06, c[1] * 1.14], [c[0] * 0.96, c[1] * 0.9 + 0.1],
      [c[0] * 0.8, c[1] * 0.82 + 0.02], [c[0] * 0.9 - 0.08, c[1] * 0.92 - 0.06],
    ];
    fillPoly(ctx, notch, mat.deep);
    strokeLine(ctx, [...notch.slice(1), notch[0]!], INK, lw * 0.8);
    strokeLine(ctx, [notch[3]!, [inward[0] + 0.05, inward[1] - 0.03], [inward[0] * 0.8, inward[1] * 0.7]], INK, lw * 0.55);
    strokeLine(ctx, [notch[2]!, [inward[0] + 0.13, inward[1] + 0.16], [inward[0] + 0.08, inward[1] + 0.3]], INK, lw * 0.45);
  }
  ctx.restore();

  ctx.beginPath();
  if (geo.smooth) traceSmooth(ctx, rim);
  else tracePoly(ctx, rim);
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw * 1.1;
  ctx.stroke();
}

/**
 * The dense cluster that erupts out of the break, painted into unit space around (0,0) with its
 * root at the bottom. Rarer geodes throw up a taller, wider fan.
 */
export function paintBurst(ctx: Ctx, crystal: CrystalDef, rarity: Rarity, lw: number): void {
  const rank = rarity === 'COMMON' ? 0 : rarity === 'RARE' ? 1 : rarity === 'EPIC' ? 2 : 3;
  const count = [7, 9, 12, 15][rank]!;
  const reach = [0.86, 1.0, 1.14, 1.24][rank]!;
  const r = rng(crystal.tier * 131 + crystal.slot * 17 + 5);
  const lit = css(mixRgb(rgb(crystal.color2), [255, 255, 255], 0.35));
  const order = Array.from({ length: count }, (_, i) => i)
    .sort((a, b) => Math.abs(b - (count - 1) / 2) - Math.abs(a - (count - 1) / 2));
  glow(ctx, 0, 0.1, reach, rgb(crystal.color2), 0.6);
  for (const i of order) {
    const t = i / (count - 1) - 0.5;
    const angle = t * (1.8 + rank * 0.26) + (r() - 0.5) * 0.16;
    const len = reach * (1 - Math.abs(t) * 0.5) * (i % 2 ? 0.72 : 0.96) * (0.88 + r() * 0.22);
    const colour = rarity === 'MYTHIC' && i % 2 ? PRISM[(i >> 1) % 5]! : [crystal.color, lit] as const;
    shard(ctx, t * 0.34, 0.34, angle, len, 0.055 + len * 0.1, colour[0], colour[1], lw);
  }
}
