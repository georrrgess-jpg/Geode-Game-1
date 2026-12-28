/**
 * The 48 crystal specimens: jewels on a small base that shows their rarity. They are pre-rendered
 * 3D sprites (art/crystals.py); the painted version below stands in while a sprite is missing or
 * still decoding.
 */
import type { CrystalDef } from '../shared/types';
import { INK, RARITY_COLOR, displayFont } from '../shared/theme';
import {
  TAU, type Ctx, type Pt, type RGB, SpriteCache, alpha, bucket, clamp, css, dprOf, fillPoly, glint,
  glow, hsl, mixRgb, orb, rays, reducedMotion, rgb, rng, strokeLine, tracePoly,
} from './geodeUtil';
import { getTier } from '../data/catalog';
import { MATERIALS, shadeOf } from './geodeShell';
import { CRYSTAL_TIPS } from './crystalMeta';
import { sharpSprite, sprite } from './sprites';

const sprites = new SpriteCache(72, 3_200_000);

/** Light direction (towards the light), upper left. */
const LX = -0.62;
const LY = -0.78;

interface Gem {
  ctx: Ctx;
  /** Tone from -1 (deep shadow) to 1 (white hot). */
  tone: (k: number) => RGB;
  c: CrystalDef;
  /** Ink outline width in unit space. */
  lw: number;
}

function makeTone(color: string, color2: string): (k: number) => RGB {
  const base = rgb(color);
  const light = rgb(color2);
  const deep = mixRgb(shadeOf(base), rgb('#1C0F3D'), 0.22);
  const white = rgb('#FFFFFF');
  return (k) => {
    if (k <= 0) return mixRgb(base, deep, -k);
    if (k < 0.62) return mixRgb(base, light, k / 0.62);
    return mixRgb(light, white, (k - 0.62) / 0.38);
  };
}

/** One flat facet with a soft vertical sheen and a bright edge. */
function facet(g: Gem, pts: Pt[], k: number, edge = 0.42): void {
  const { ctx } = g;
  let top = Infinity;
  let bottom = -Infinity;
  for (const p of pts) {
    top = Math.min(top, p[1]);
    bottom = Math.max(bottom, p[1]);
  }
  const grad = ctx.createLinearGradient(0, top, 0, bottom + 0.001);
  grad.addColorStop(0, css(g.tone(k + 0.2)));
  grad.addColorStop(1, css(g.tone(k - 0.16)));
  fillPoly(ctx, pts, grad);
  // An inner reflection: each face shows a sliver of the facets behind it.
  if (pts.length >= 3) {
    const a = pts[0]!;
    const b = pts[1]!;
    const c = pts[pts.length - 1]!;
    const mid = (p: Pt, q: Pt, t: number): Pt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    const far = pts[Math.floor(pts.length / 2)]!;
    fillPoly(ctx, [mid(a, b, 0.12), mid(a, far, 0.62), mid(a, c, 0.55)], css(g.tone(Math.max(-1, Math.min(1, k + (k > 0.2 ? -0.42 : 0.5)))), 0.34));
  }
  ctx.strokeStyle = css(g.tone(Math.min(1, k + 0.55)), edge);
  ctx.lineWidth = g.lw * 0.38;
  ctx.stroke();
}

function outline(g: Gem, pts: Pt[], width = g.lw): void {
  g.ctx.beginPath();
  tracePoly(g.ctx, pts);
  g.ctx.strokeStyle = INK;
  g.ctx.lineWidth = width;
  g.ctx.stroke();
}

/** Outline-to-table faceting used by nuggets, hearts and other cut stones. */
function cutStone(g: Gem, edge: Pt[], table: Pt[], tableTone = 0.3, spread = 0.75): void {
  const n = edge.length;
  let cx = 0;
  let cy = 0;
  for (const p of edge) {
    cx += p[0] / n;
    cy += p[1] / n;
  }
  for (let i = 0; i < n; i++) {
    const a = edge[i]!;
    const b = edge[(i + 1) % n]!;
    const nx = (a[0] + b[0]) / 2 - cx;
    const ny = (a[1] + b[1]) / 2 - cy;
    const len = Math.hypot(nx, ny) || 1;
    const lit = (nx * LX + ny * LY) / len;
    const k = lit * spread + (i % 2 ? 0.08 : -0.08);
    const ta = table[i]!;
    const tb = table[(i + 1) % n]!;
    facet(g, [a, b, tb], k);
    facet(g, [a, tb, ta], k + (i % 2 ? -0.16 : 0.16));
  }
  facet(g, table, tableTone, 0.6);
  outline(g, edge);
}

/** A faceted hexagonal crystal point growing from (bx, by). */
function point(g: Gem, bx: number, by: number, len: number, w: number, angle: number, k = 0): void {
  const { ctx } = g;
  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(angle);
  const sh = -len + Math.min(len * 0.36, w * 1.5);
  const tipX = -w * 0.05;
  const a: Pt = [-w * 0.86, 0];
  const b: Pt = [-w * 0.34, w * 0.2];
  const c: Pt = [w * 0.46, w * 0.18];
  const d: Pt = [w * 0.9, 0];
  const a2: Pt = [-w, sh + w * 0.16];
  const b2: Pt = [-w * 0.34, sh + w * 0.42];
  const c2: Pt = [w * 0.48, sh + w * 0.36];
  const d2: Pt = [w, sh + w * 0.04];
  const tip: Pt = [tipX, -len];
  facet(g, [a, b, b2, a2], k + 0.32);
  facet(g, [b, c, c2, b2], k - 0.04);
  facet(g, [c, d, d2, c2], k - 0.58);
  facet(g, [a2, b2, tip], k + 0.66);
  facet(g, [b2, c2, tip], k + 0.34);
  facet(g, [c2, d2, tip], k - 0.28);
  // Glossy streak down the lit face and an inner reflection.
  strokeLine(ctx, [[-w * 0.64, sh + w * 0.45], [-w * 0.58, -w * 0.25]], 'rgba(255,255,255,0.75)', w * 0.12);
  strokeLine(ctx, [[w * 0.3, sh * 0.62], [-w * 0.14, sh * 0.18]], css(g.tone(0.75), 0.55), w * 0.09);
  outline(g, [a, a2, tip, d2, d, c, b], g.lw * (w < 0.14 ? 0.75 : 1));
  ctx.restore();
}

function blade(g: Gem, bx: number, by: number, len: number, w: number, angle: number, k = 0): void {
  const { ctx } = g;
  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(angle);
  const l0: Pt = [-w * 0.8, 0];
  const l1: Pt = [-w, -len * 0.46];
  const tip: Pt = [w * 0.22, -len];
  const r1: Pt = [w, -len * 0.56];
  const r0: Pt = [w * 0.62, 0];
  const m: Pt = [-w * 0.05, -len * 0.4];
  facet(g, [l0, l1, m], k + 0.3);
  facet(g, [l1, tip, m], k + 0.68);
  facet(g, [tip, r1, m], k - 0.12);
  facet(g, [r1, r0, m], k - 0.55);
  facet(g, [r0, l0, m], k - 0.25);
  strokeLine(ctx, [[-w * 0.66, -len * 0.42], [w * 0.06, -len * 0.84]], 'rgba(255,255,255,0.8)', w * 0.13);
  outline(g, [l0, l1, tip, r1, r0]);
  ctx.restore();
}

function sparkleDot(ctx: Ctx, x: number, y: number, s: number): void {
  glint(ctx, x, y, s, '#FFFFFF', 0.95);
}

// ---------- Shapes ----------
function shapePoint(g: Gem): void {
  point(g, -0.3, 0.6, 0.72, 0.17, -0.5, -0.12);
  point(g, 0.34, 0.6, 0.62, 0.16, 0.56, -0.2);
  point(g, 0.02, 0.66, 1.46, 0.31, 0.03, 0.02);
  point(g, -0.2, 0.72, 0.42, 0.12, -0.16, 0.1);
  sparkleDot(g.ctx, -0.14, -0.38, 0.14);
}

function shapeCluster(g: Gem): void {
  point(g, -0.3, 0.6, 0.9, 0.18, -0.62, -0.18);
  point(g, 0.34, 0.6, 0.86, 0.18, 0.66, -0.3);
  point(g, -0.14, 0.62, 1.16, 0.21, -0.24, -0.05);
  point(g, 0.2, 0.62, 1.04, 0.2, 0.28, -0.18);
  point(g, 0.0, 0.68, 1.34, 0.25, 0.02, 0.08);
  point(g, -0.36, 0.72, 0.52, 0.15, -0.34, 0.14);
  point(g, 0.32, 0.74, 0.46, 0.15, 0.4, 0.02);
  sparkleDot(g.ctx, -0.1, -0.36, 0.13);
}

function shapeNugget(g: Gem): void {
  const edge: Pt[] = [
    [-0.66, 0.2], [-0.56, -0.24], [-0.2, -0.54], [0.24, -0.58], [0.6, -0.3],
    [0.72, 0.14], [0.5, 0.56], [0.02, 0.68], [-0.46, 0.56],
  ];
  const table: Pt[] = edge.map(([x, y]) => [x * 0.55 - 0.05, y * 0.52 - 0.05]);
  cutStone(g, edge, table, 0.14, 0.7);
  const { ctx } = g;
  ctx.save();
  ctx.beginPath();
  tracePoly(ctx, edge);
  ctx.clip();
  // Agate bands / tiger-eye chatoyancy.
  const r = rng(g.c.tier * 31 + g.c.slot);
  for (let i = 0; i < 5; i++) {
    const y = -0.38 + i * 0.22 + (r() - 0.5) * 0.08;
    ctx.beginPath();
    ctx.moveTo(-0.8, y + 0.16);
    ctx.bezierCurveTo(-0.25, y - 0.14, 0.2, y + 0.16, 0.85, y - 0.2);
    ctx.strokeStyle = css(g.tone(i % 2 ? 0.66 : -0.5), i % 2 ? 0.5 : 0.34);
    ctx.lineWidth = 0.045 + r() * 0.05;
    ctx.stroke();
  }
  ctx.restore();
  glow(ctx, -0.26, -0.26, 0.3, [255, 255, 255], 0.55);
  outline(g, edge);
  point(g, 0.52, 0.66, 0.46, 0.12, 0.6, 0.06);
  sparkleDot(ctx, -0.3, -0.28, 0.14);
}

function prismBody(g: Gem, cx: number, cy: number, h: number, w: number, angle: number, k: number): void {
  const { ctx } = g;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  const top: Pt = [0, -h];
  const bot: Pt = [0, h];
  const sh = h * 0.6;
  const xs = [-w, -w * 0.36, w * 0.42, w];
  const up: Pt[] = xs.map((x, i) => [x, -sh + (i === 1 || i === 2 ? w * 0.26 : 0)]);
  const dn: Pt[] = xs.map((x, i) => [x, sh + (i === 1 || i === 2 ? w * 0.26 : 0)]);
  const tones = [0.34, -0.02, -0.56];
  for (let i = 0; i < 3; i++) {
    facet(g, [up[i]!, up[i + 1]!, dn[i + 1]!, dn[i]!], k + tones[i]!);
    facet(g, [up[i]!, top, up[i + 1]!], k + tones[i]! + 0.34);
    facet(g, [dn[i]!, dn[i + 1]!, bot], k + tones[i]! - 0.3);
  }
  // Refraction streaks in spectrum colours.
  const spectrum = ['rgba(255,120,190,0.55)', 'rgba(255,230,110,0.55)', 'rgba(110,240,255,0.6)'];
  for (let i = 0; i < 3; i++) {
    const y = -sh * 0.5 + i * h * 0.2;
    strokeLine(ctx, [[-w * 0.28, y + w * 0.5], [w * 0.34, y]], spectrum[i]!, w * 0.11);
  }
  strokeLine(ctx, [[-w * 0.7, -sh * 0.8], [-w * 0.7, sh * 0.7]], 'rgba(255,255,255,0.8)', w * 0.13);
  outline(g, [up[0]!, top, up[3]!, dn[3]!, bot, dn[0]!]);
  ctx.restore();
}

function shapePrism(g: Gem): void {
  prismBody(g, -0.38, 0.3, 0.46, 0.14, -0.38, -0.12);
  prismBody(g, 0.42, 0.34, 0.4, 0.13, 0.42, -0.2);
  prismBody(g, 0.02, -0.12, 0.8, 0.31, 0.07, 0.04);
  sparkleDot(g.ctx, -0.2, -0.52, 0.15);
}

function shapeShard(g: Gem): void {
  blade(g, -0.28, 0.64, 0.9, 0.17, -0.55, -0.1);
  blade(g, 0.3, 0.64, 0.98, 0.18, 0.46, -0.22);
  blade(g, -0.02, 0.68, 1.46, 0.28, 0.06, 0.02);
  blade(g, -0.34, 0.74, 0.46, 0.12, -0.2, 0.16);
  sparkleDot(g.ctx, -0.12, -0.36, 0.15);
}

function starPoints(cx: number, cy: number, outer: number, inner: number, n: number, rot: number): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * Math.PI) / n - Math.PI / 2;
    const r = i % 2 ? inner : outer;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

function facetedStar(g: Gem, cx: number, cy: number, outer: number, inner: number, rot: number, k: number): void {
  const pts = starPoints(cx, cy, outer, inner, 5, rot);
  const mid: Pt = [cx, cy];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    const nx = (a[0] + b[0]) / 2 - cx;
    const ny = (a[1] + b[1]) / 2 - cy;
    const lit = (nx * LX + ny * LY) / (Math.hypot(nx, ny) || 1);
    facet(g, [mid, a, b], k + lit * 0.45 + (i % 2 ? 0.34 : -0.3), 0.6);
  }
  outline(g, pts);
}

function shapeStar(g: Gem): void {
  point(g, -0.3, 0.68, 0.46, 0.13, -0.48, -0.15);
  point(g, 0.34, 0.68, 0.4, 0.12, 0.52, -0.2);
  point(g, 0.0, 0.68, 0.6, 0.16, 0.0, -0.1);
  facetedStar(g, 0.01, -0.14, 0.78, 0.39, 0.06, 0.06);
  const inner = starPoints(0.01, -0.14, 0.34, 0.18, 5, 0.06);
  fillPoly(g.ctx, inner, css(g.tone(0.78), 0.82));
  g.ctx.strokeStyle = css(g.tone(1), 0.9);
  g.ctx.lineWidth = g.lw * 0.4;
  g.ctx.stroke();
  glow(g.ctx, -0.02, -0.18, 0.28, [255, 255, 255], 0.75);
  sparkleDot(g.ctx, -0.16, -0.34, 0.17);
}

function shapeCrown(g: Gem): void {
  const { ctx } = g;
  const tips: Array<[number, number, number, number]> = [
    [-0.54, 0.78, -0.4, 0.14], [0.54, 0.78, 0.4, 0.14], [-0.3, 0.96, -0.2, 0.155], [0.3, 0.96, 0.2, 0.155],
    [0, 1.24, 0, 0.19],
  ];
  for (const [x, len, ang, w] of tips) point(g, x, 0.34, len, w, ang, x > 0 ? -0.14 : 0.06);
  // Golden band.
  const gold: Gem = { ...g, tone: makeTone('#F2A61B', '#FFE487') };
  const band: Pt[] = [[-0.7, 0.14], [-0.28, 0.27], [0.28, 0.27], [0.7, 0.14], [0.62, 0.6], [0.26, 0.72], [-0.26, 0.72], [-0.62, 0.6]];
  facet(gold, [band[0]!, band[1]!, band[6]!, band[7]!], 0.4);
  facet(gold, [band[1]!, band[2]!, band[5]!, band[6]!], 0.05);
  facet(gold, [band[2]!, band[3]!, band[4]!, band[5]!], -0.42);
  outline(g, band);
  strokeLine(ctx, [[-0.66, 0.24], [-0.27, 0.37], [0.27, 0.37], [0.66, 0.24]], 'rgba(255,250,210,0.85)', g.lw * 0.8);
  const jewel = (x: number, y: number, s: number): void => {
    const e: Pt[] = [[x, y - s], [x + s * 0.8, y], [x, y + s], [x - s * 0.8, y]];
    cutStone(g, e, e.map(([px, py]) => [x + (px - x) * 0.45, y + (py - y) * 0.45]), 0.5, 0.8);
  };
  jewel(0, 0.49, 0.15);
  jewel(-0.44, 0.45, 0.1);
  jewel(0.44, 0.45, 0.1);
  sparkleDot(ctx, -0.06, -0.62, 0.15);
}

function heartPoints(cx: number, cy: number, s: number, n: number): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const t = Math.PI + (i * TAU) / n; // start at the bottom point
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
    pts.push([cx + (x / 16) * s, cy + (y / 16) * s]);
  }
  return pts;
}

function shapeHeart(g: Gem): void {
  point(g, -0.36, 0.7, 0.5, 0.13, -0.7, -0.15);
  point(g, 0.38, 0.7, 0.46, 0.13, 0.72, -0.25);
  const edge = heartPoints(0, -0.12, 0.74, 16);
  const table = heartPoints(0, -0.16, 0.43, 16);
  cutStone(g, edge, table, 0.22, 0.72);
  glow(g.ctx, 0.04, 0.06, 0.36, g.tone(0.6), 0.6);
  const { ctx } = g;
  ctx.beginPath();
  ctx.ellipse(-0.36, -0.42, 0.14, 0.075, -0.7, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fill();
  sparkleDot(ctx, 0.36, -0.36, 0.14);
}

function shapeNeedle(g: Gem): void {
  const spikes: Array<[number, number, number]> = [
    [-1.0, 0.82, 0.07], [1.02, 0.78, 0.07], [-0.68, 1.05, 0.085], [0.7, 1.02, 0.085],
    [-0.38, 1.28, 0.095], [0.4, 1.18, 0.095], [0.14, 1.34, 0.1], [-0.12, 1.55, 0.12],
  ];
  spikes.forEach(([a, len, w], i) => point(g, a * 0.22, 0.64, len, w, a * 0.82, i % 2 ? -0.14 : 0.16));
  point(g, -0.08, 0.72, 0.62, 0.1, -0.18, 0.2);
  point(g, 0.2, 0.74, 0.48, 0.09, 0.34, 0.05);
  sparkleDot(g.ctx, -0.17, -0.86, 0.14);
}

function shapeOrb(g: Gem): void {
  const { ctx } = g;
  const cx = 0;
  const cy = -0.02;
  const R = 0.62;
  const grad = ctx.createRadialGradient(cx - 0.22, cy - 0.26, 0.05, cx, cy, R);
  grad.addColorStop(0, css(g.tone(0.85)));
  grad.addColorStop(0.35, css(g.tone(0.35)));
  grad.addColorStop(0.72, css(g.tone(0)));
  grad.addColorStop(1, css(g.tone(-0.7)));
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, TAU);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Play of colour: inner flecks of the second colour and spectrum tints.
  const r = rng(g.c.tier * 97 + g.c.slot * 13);
  for (let i = 0; i < 18; i++) {
    const a = r() * TAU;
    const d = Math.sqrt(r()) * R * 0.85;
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    const s = 0.03 + r() * 0.075;
    fillPoly(ctx, [[x - s, y + s * 0.2], [x - s * 0.3, y - s * 0.7], [x + s * 0.4, y - s * 0.9], [x + s, y + s * 0.1], [x - s * 0.1, y + s * 0.6]],
      i % 3 === 0 ? hsl(r() * 360, 95, 70, 0.42) : css(g.tone(0.45 + r() * 0.4), 0.48));
  }
  // Swirl.
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(cx + 0.04, cy + 0.08, R * (0.34 + i * 0.2), R * (0.14 + i * 0.08), -0.5, 0.2 + i, 3.6 + i);
    ctx.strokeStyle = css(g.tone(0.8), 0.45);
    ctx.lineWidth = 0.04;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.86, 0.15, 1.9);
  ctx.strokeStyle = css(g.tone(0.6), 0.75);
  ctx.lineWidth = 0.075;
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, TAU);
  ctx.strokeStyle = INK;
  ctx.lineWidth = g.lw;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx - 0.26, cy - 0.3, 0.18, 0.11, -0.65, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx - 0.38, cy - 0.06, 0.04, 0, TAU);
  ctx.fill();
  // Claws of crystal holding the orb.
  point(g, -0.36, 0.72, 0.42, 0.13, -0.3, -0.05);
  point(g, 0.36, 0.72, 0.38, 0.13, 0.34, -0.2);
  point(g, 0.02, 0.76, 0.3, 0.11, 0.02, 0.1);
}

function dropPoints(cx: number, top: number, bottom: number, rad: number): Pt[] {
  const pts: Pt[] = [[cx, top]];
  const cy = bottom - rad;
  for (let i = 0; i <= 12; i++) {
    const a = -0.55 + (i / 12) * (Math.PI + 1.1);
    pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
  }
  return pts;
}

function shapeDrop(g: Gem): void {
  const { ctx } = g;
  const pts = dropPoints(0, -0.86, 0.6, 0.52);
  const grad = ctx.createRadialGradient(-0.2, -0.04, 0.04, 0, 0.1, 0.76);
  grad.addColorStop(0, css(g.tone(0.95)));
  grad.addColorStop(0.4, css(g.tone(0.4)));
  grad.addColorStop(0.75, css(g.tone(0)));
  grad.addColorStop(1, css(g.tone(-0.45)));
  fillPoly(ctx, pts, grad);
  ctx.save();
  ctx.clip();
  // Pearly iridescence.
  glow(ctx, 0.2, 0.3, 0.4, rgb('#FF9CCB'), 0.5);
  glow(ctx, -0.25, 0.34, 0.34, rgb('#9CE8FF'), 0.45);
  ctx.beginPath();
  ctx.arc(0, 0.08, 0.42, 0.1, 2.3);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 0.07;
  ctx.stroke();
  strokeLine(ctx, [[0, -0.86], [0.2, -0.16], [0.36, 0.2]], css(g.tone(0.7), 0.7), 0.035);
  strokeLine(ctx, [[0, -0.86], [-0.14, -0.24], [-0.4, 0.14]], css(g.tone(0.85), 0.6), 0.03);
  ctx.restore();
  outline(g, pts);
  ctx.beginPath();
  ctx.ellipse(-0.2, -0.12, 0.1, 0.22, 0.5, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fill();
  point(g, -0.4, 0.74, 0.4, 0.12, -0.5, -0.05);
  point(g, 0.42, 0.74, 0.36, 0.12, 0.55, -0.2);
  sparkleDot(ctx, 0.22, -0.4, 0.13);
}

function leafBlade(g: Gem, bx: number, by: number, len: number, w: number, angle: number, k: number): void {
  const { ctx } = g;
  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(angle);
  const N = 5;
  const spine: Pt[] = [];
  const left: Pt[] = [];
  const right: Pt[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const bend = Math.sin(t * Math.PI) * w * 0.14;
    const wide = Math.sin(Math.pow(t, 0.8) * Math.PI) * w;
    spine.push([bend, -len * t]);
    left.push([bend - wide, -len * t + wide * 0.16]);
    right.push([bend + wide, -len * t + wide * 0.16]);
  }
  for (let i = 0; i < N; i++) {
    facet(g, [spine[i]!, spine[i + 1]!, left[i + 1]!, left[i]!], k + (i % 2 ? 0.55 : 0.24));
    facet(g, [spine[i]!, spine[i + 1]!, right[i + 1]!, right[i]!], k + (i % 2 ? -0.14 : -0.42));
  }
  strokeLine(ctx, spine, css(g.tone(0.85), 0.95), w * 0.09);
  for (let i = 1; i < N - 1; i++) {
    strokeLine(ctx, [spine[i]!, left[i + 1]!], css(g.tone(0.8), 0.55), w * 0.045);
    strokeLine(ctx, [spine[i]!, right[i + 1]!], css(g.tone(0.6), 0.4), w * 0.045);
  }
  outline(g, [...left, ...right.slice(1, N).reverse()]);
  ctx.restore();
}

function shapeLeaf(g: Gem): void {
  leafBlade(g, -0.12, 0.62, 0.96, 0.26, -0.82, -0.14);
  leafBlade(g, 0.14, 0.62, 0.84, 0.23, 0.9, -0.24);
  leafBlade(g, -0.02, 0.68, 1.5, 0.42, 0.16, 0.04);
  sparkleDot(g.ctx, -0.16, -0.38, 0.15);
}

const SHAPES: Record<CrystalDef['shape'], (g: Gem) => void> = {
  point: shapePoint,
  cluster: shapeCluster,
  nugget: shapeNugget,
  prism: shapePrism,
  shard: shapeShard,
  star: shapeStar,
  crown: shapeCrown,
  heart: shapeHeart,
  needle: shapeNeedle,
  orb: shapeOrb,
  drop: shapeDrop,
  leaf: shapeLeaf,
};

/** The plinth: rough stone, silver-bound stone, rune-lit obsidian or a jewelled golden dais. */
function paintBase(g: Gem): void {
  const { ctx, c } = g;
  const mat = MATERIALS[getTier(c.tier).silhouette];
  const stoneColours: Record<CrystalDef['rarity'], [string, string]> = {
    COMMON: [mat.base, mat.hi],
    RARE: [mat.base, mat.hi],
    EPIC: ['#3A1F5C', '#B78CE8'],
    MYTHIC: ['#E8A012', '#FFF4B0'],
  };
  const stone: Gem = { ...g, tone: makeTone(...stoneColours[c.rarity]) };
  const edge: Pt[] = [
    [-0.78, 0.79], [-0.65, 0.6], [-0.3, 0.5], [0.18, 0.53], [0.62, 0.58], [0.8, 0.78], [0.56, 0.95], [-0.54, 0.96],
  ];
  const table: Pt[] = [
    [-0.57, 0.72], [-0.46, 0.64], [-0.2, 0.58], [0.14, 0.61], [0.44, 0.65], [0.58, 0.74], [0.38, 0.8], [-0.38, 0.8],
  ];
  cutStone(stone, edge, table, 0.06, 0.62);
  const band = (color: string, lit: string): void => {
    strokeLine(ctx, [[-0.7, 0.81], [-0.4, 0.875], [0.4, 0.875], [0.71, 0.8]], INK, 0.1);
    strokeLine(ctx, [[-0.7, 0.81], [-0.4, 0.875], [0.4, 0.875], [0.71, 0.8]], color, 0.066);
    strokeLine(ctx, [[-0.68, 0.795], [-0.4, 0.858], [0.38, 0.858]], lit, 0.018);
  };
  const stud = (x: number, y: number, s: number, color: string, pale: string): void => {
    const d: Pt[] = [[x, y - s], [x + s, y], [x, y + s], [x - s, y]];
    fillPoly(ctx, d, color);
    fillPoly(ctx, [d[3]!, d[0]!, [x, y]], pale);
    ctx.beginPath();
    tracePoly(ctx, d);
    ctx.strokeStyle = INK;
    ctx.lineWidth = g.lw * 0.6;
    ctx.stroke();
  };
  if (c.rarity === 'RARE') {
    band('#B9D2F0', '#FFFFFF');
    stud(0, 0.875, 0.085, '#1C8CFF', '#BDE6FF');
  } else if (c.rarity === 'EPIC') {
    band('#A64BF0', '#F2C8FF');
    stud(0, 0.875, 0.095, '#E05BFF', '#FBD8FF');
    stud(-0.42, 0.87, 0.06, '#E05BFF', '#FBD8FF');
    stud(0.42, 0.87, 0.06, '#E05BFF', '#FBD8FF');
  } else if (c.rarity === 'MYTHIC') {
    band('#FFD23A', '#FFFBD0');
    stud(0, 0.87, 0.115, '#FF3D7F', '#FFC2D8');
    stud(-0.4, 0.875, 0.07, '#19C8E8', '#C8FAFF');
    stud(0.4, 0.875, 0.07, '#22C873', '#CCFFE2');
  }
}

/** Little points crowding the foot of the specimen; rarer stones gather more. */
function paintChips(g: Gem): void {
  point(g, -0.54, 0.78, 0.24, 0.072, -0.5, 0.1);
  point(g, 0.54, 0.8, 0.22, 0.072, 0.55, -0.05);
  point(g, 0.4, 0.84, 0.16, 0.055, 0.15, 0.2);
  if (g.c.rarity === 'COMMON') return;
  point(g, -0.36, 0.84, 0.17, 0.056, -0.2, 0.22);
  if (g.c.rarity !== 'MYTHIC') return;
  point(g, -0.66, 0.77, 0.3, 0.07, -0.85, 0.12);
  point(g, 0.67, 0.77, 0.28, 0.07, 0.9, 0);
}

/** Fire inside the stone, a cool lower edge, a polished sheen and inclusions. Gem pixels only. */
function paintInner(g: Gem): void {
  const { ctx, c } = g;
  ctx.globalCompositeOperation = 'source-atop';
  glow(ctx, 0.04, 0.26, 0.56, g.tone(0.5), 0.45);
  glow(ctx, -0.22, -0.38, 0.34, [255, 255, 255], 0.16);
  const fall = ctx.createLinearGradient(-0.3, -0.3, 0.8, 0.8);
  fall.addColorStop(0, 'rgba(28,15,61,0)');
  fall.addColorStop(1, 'rgba(28,15,61,0.34)');
  ctx.fillStyle = fall;
  ctx.fillRect(-1, -1, 2, 2);
  fillPoly(ctx, [[-1, -0.02], [1, -0.86], [1, -0.72], [-1, 0.12]], 'rgba(255,255,255,0.12)');
  // Inclusions, different for every stone.
  const r = rng(c.tier * 1009 + c.slot * 131 + 7);
  const starry = c.tier === 8 || c.shape === 'orb' || c.shape === 'star';
  for (let i = 0; i < (starry ? 26 : 9); i++) {
    const x = (r() - 0.5) * 1.3;
    const y = (r() - 0.55) * 1.4;
    const s = 0.007 + r() * r() * 0.02;
    ctx.fillStyle = i % 3 === 0 ? css(g.tone(1), 0.85) : i % 3 === 1 ? 'rgba(255,255,255,0.6)' : css(g.tone(-0.5), 0.4);
    ctx.beginPath();
    ctx.arc(x, y, s, 0, TAU);
    ctx.fill();
  }
  if (c.rarity !== 'COMMON') glint(ctx, (r() - 0.5) * 0.6, (r() - 0.3) * 0.7, 0.06, '#FFFFFF', 0.85);
  ctx.globalCompositeOperation = 'source-over';
}

let scratch: HTMLCanvasElement | null = null;
let shadow: HTMLCanvasElement | null = null;

function paintSpecimen(ctx: Ctx, c: CrystalDef, lw: number, base: boolean): void {
  const g: Gem = { ctx, tone: makeTone(c.color, c.color2), c, lw };
  if (base) paintBase(g);
  // The gem is built apart so its inner light never spills onto the plinth.
  scratch ??= document.createElement('canvas');
  scratch.width = ctx.canvas.width;
  scratch.height = ctx.canvas.height;
  const layer = scratch.getContext('2d');
  if (!layer) return;
  layer.lineJoin = 'round';
  layer.lineCap = 'round';
  layer.setTransform(ctx.getTransform());
  const gem: Gem = { ...g, ctx: layer };
  SHAPES[c.shape](gem);
  paintInner(gem);
  // A heavy ink edge round the whole gem: its silhouette, stamped a little off in every direction.
  shadow ??= document.createElement('canvas');
  shadow.width = scratch.width;
  shadow.height = scratch.height;
  const dark = shadow.getContext('2d');
  if (!dark) return;
  dark.drawImage(scratch, 0, 0);
  dark.globalCompositeOperation = 'source-in';
  dark.fillStyle = INK;
  dark.fillRect(0, 0, shadow.width, shadow.height);
  const edge = lw * Math.abs(ctx.getTransform().a) * 0.62;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < 8; i++) ctx.drawImage(shadow, Math.cos((i / 8) * TAU) * edge, Math.sin((i / 8) * TAU) * edge);
  ctx.drawImage(scratch, 0, 0);
  ctx.restore();
  if (base) paintChips(g);
}

type Look = 'full' | 'dim' | 'locked';

/** The render for a `px` wide specimen: Epic and Mythic stones have a larger one for close-ups. */
const artFor = (c: CrystalDef, px = 0): HTMLImageElement | null =>
  px > 0 ? sharpSprite(`crystal/${c.id}`, px) : sprite(`crystal/${c.id}`);

/** Caching a render any larger than it was made only costs memory. */
const cachedSize = (px: number, art: HTMLImageElement | null): number => (art ? Math.min(px, art.naturalWidth) : px);

/** The rendered and painted versions cache apart, so the render takes over once it has decoded. */
const cacheKey = (c: CrystalDef, px: number, base: boolean, look: Look, art: HTMLImageElement | null): string =>
  `${c.id}|${cachedSize(px, art)}|${base ? 1 : 0}|${look}|${art ? 'a' : 'p'}`;

function lockedFill(ctx: Ctx, px: number): CanvasGradient {
  const grad = ctx.createLinearGradient(0, 0, px, px);
  grad.addColorStop(0, '#1F5A5E');
  grad.addColorStop(0.45, '#0D2F35');
  grad.addColorStop(1, '#06161B');
  return grad;
}

/** An undiscovered crystal from its render: a dark shape with a rim in its rarity's colour. */
function paintSilhouette(ctx: Ctx, art: HTMLImageElement, px: number, rim: string): void {
  scratch ??= document.createElement('canvas');
  scratch.width = px;
  scratch.height = px;
  const cut = scratch.getContext('2d');
  if (!cut) return;
  cut.imageSmoothingQuality = 'high';
  cut.drawImage(art, 0, 0, px, px);
  // Multiplying the alpha by itself drops the soft halo, which would blur the shape into a cloud.
  cut.globalCompositeOperation = 'destination-in';
  for (let i = 0; i < 5; i++) cut.drawImage(art, 0, 0, px, px);
  cut.globalCompositeOperation = 'source-in';
  cut.fillStyle = rim;
  cut.fillRect(0, 0, px, px);
  const edge = Math.max(1, px * 0.016);
  for (let i = 0; i < 8; i++) ctx.drawImage(scratch, Math.cos((i / 8) * TAU) * edge, Math.sin((i / 8) * TAU) * edge);
  cut.fillStyle = lockedFill(cut, px);
  cut.fillRect(0, 0, px, px);
  ctx.drawImage(scratch, 0, 0);
  // a ghost of the facets inside the shadow: enough to make you want to see it lit
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = 0.09;
  ctx.drawImage(art, 0, 0, px, px);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

/** Cached sprite of a specimen, square, about `px` wide. Unit space [-1,1] maps to the full sprite. */
function specimen(c: CrystalDef, px: number, cssSize: number, base: boolean, look: Look): HTMLCanvasElement {
  const art = base ? artFor(c, px) : null;
  const size = cachedSize(px, art);
  return sprites.get(cacheKey(c, px, base, look, art), size, size, (ctx) => {
    if (art) {
      ctx.imageSmoothingQuality = 'high';
      if (look === 'locked') {
        paintSilhouette(ctx, art, size, RARITY_COLOR[c.rarity]);
        return;
      }
      ctx.drawImage(art, 0, 0, size, size);
    } else {
      const lwCss = clamp(cssSize * 0.018, 1.15, 3.6);
      ctx.setTransform(size / 2, 0, 0, size / 2, size / 2, size / 2);
      paintSpecimen(ctx, c, lwCss / (cssSize / 2), base);
    }
    if (look === 'full') return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-atop';
    if (look === 'dim') {
      ctx.fillStyle = 'rgba(38,28,52,0.34)';
    } else {
      ctx.fillStyle = lockedFill(ctx, size);
      ctx.globalAlpha = 0.97;
    }
    ctx.fillRect(0, 0, size, size);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  });
}

/**
 * Internal: draw just the gem art (used inside geode caverns). `rest` is the size it settles
 * at, so a pop-in animation reuses one sprite.
 */
export function drawSpecimenSprite(
  ctx: Ctx, c: CrystalDef, x: number, y: number, size: number, rest: number, dim: boolean,
): void {
  if (size <= 1) return;
  const img = specimen(c, bucket(rest * dprOf(ctx)), rest, true, dim ? 'dim' : 'full');
  ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
}

/** Whether a find would be drawn from its picture now, or still from the shapes that stand in for it. */
export const specimenArrived = (c: CrystalDef): boolean => artFor(c) !== null;

/** Internal: paint a specimen sprite ahead of time. Returns true if it had to paint. */
export function warmSpecimen(ctx: Ctx, c: CrystalDef, rest: number): boolean {
  const px = bucket(rest * dprOf(ctx));
  if (sprites.has(cacheKey(c, px, true, 'full', artFor(c, px)))) return false;
  specimen(c, px, rest, true, 'full');
  return true;
}

function flourishBack(ctx: Ctx, c: CrystalDef, x: number, y: number, h: number, time: number, strong: boolean): void {
  const col = rgb(c.color);
  const cy = y - h * 0.08;
  if (strong) orb(ctx, x, cy, h * 1.05, [255, 236, 180], 0.55);
  switch (c.rarity) {
    case 'COMMON':
      orb(ctx, x, cy, h * 0.82, mixRgb(col, [255, 255, 255], 0.4), 0.24);
      break;
    case 'RARE':
      orb(ctx, x, cy, h, mixRgb(col, rgb('#4FB6FF'), 0.6), 0.55);
      break;
    case 'EPIC':
      orb(ctx, x, cy, h * 1.04, mixRgb(col, rgb(c.color2), 0.6), 0.7);
      rays(ctx, x, cy, h * 0.98, 8, -time * 0.22, () => c.color2, 0.24);
      break;
    case 'MYTHIC':
      orb(ctx, x, cy, h * 1.06, rgb('#FFB020'), 0.75);
      rays(ctx, x, cy, h * 1.02, 12, time * 0.3, (i) => (i % 2 ? '#FFE27A' : hsl(time * 40 + i * 30, 95, 68)), 0.38);
      break;
  }
}

const GLINTS: Array<[number, number]> = [[-0.55, -0.45], [0.55, -0.25], [0.2, -0.7], [-0.6, 0.1], [0.5, 0.3]];
const GLINT_COUNT: Record<CrystalDef['rarity'], number> = { COMMON: 1, RARE: 2, EPIC: 3, MYTHIC: 5 };
/** Seconds between sweeps of light across a stone: the rarer it is, the more often it shines. */
const SHINE_EVERY: Record<CrystalDef['rarity'], number> = { COMMON: 5.2, RARE: 3.8, EPIC: 2.8, MYTHIC: 2.1 };
const SHINE_FOR = 0.7;

let shine: HTMLCanvasElement | null = null;

/** A band of light sliding across the stone itself. Only drawn while it is actually crossing. */
function sweep(ctx: Ctx, c: CrystalDef, img: HTMLCanvasElement, x: number, y: number, size: number, time: number): void {
  const every = SHINE_EVERY[c.rarity];
  const t = (time + c.tier * 0.53 + c.slot * 0.91) % every;
  if (t > SHINE_FOR) return;
  const px = Math.min(img.width, 384);
  shine ??= document.createElement('canvas');
  if (shine.width !== px || shine.height !== px) shine.width = shine.height = px;
  const s = shine.getContext('2d');
  if (!s) return;
  const at = (t / SHINE_FOR) * 2.4 - 0.7;
  const band = s.createLinearGradient((at - 0.22) * px, (at - 0.22) * px * 0.45, (at + 0.22) * px, (at + 0.22) * px * 0.45);
  band.addColorStop(0, 'rgba(255,255,255,0)');
  band.addColorStop(0.5, c.rarity === 'MYTHIC' ? 'rgba(255,240,170,0.95)' : 'rgba(255,255,255,0.85)');
  band.addColorStop(1, 'rgba(255,255,255,0)');
  s.globalCompositeOperation = 'source-over';
  s.clearRect(0, 0, px, px);
  s.drawImage(img, 0, 0, px, px);
  s.globalCompositeOperation = 'source-in';
  s.fillStyle = band;
  s.fillRect(0, 0, px, px);
  const was = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(shine, x - size / 2, y - size / 2, size, size);
  ctx.globalCompositeOperation = was;
}

/** Twinkles that come and go on the stone's own points, and motes circling the great ones. */
function flourishFront(ctx: Ctx, c: CrystalDef, x: number, y: number, h: number, time: number): void {
  const tips = CRYSTAL_TIPS[c.id];
  const spots = tips && tips.length ? tips : GLINTS;
  const n = GLINT_COUNT[c.rarity];
  const tint = c.rarity === 'MYTHIC' ? '#FFF3B0' : '#FFFFFF';
  for (let i = 0; i < n; i++) {
    const clock = time * 0.62 + i * 0.37 + c.tier * 0.13 + c.slot * 0.29;
    const k = clock % 1;
    if (k > 0.55) continue;
    const spot = spots[(i + Math.floor(clock)) % spots.length]!;
    const a = Math.sin((k / 0.55) * Math.PI);
    glint(ctx, x + spot[0] * h, y + spot[1] * h, h * (0.1 + 0.13 * a), tint, a);
  }
  if (c.rarity === 'EPIC' || c.rarity === 'MYTHIC') {
    const count = c.rarity === 'MYTHIC' ? 5 : 3;
    for (let i = 0; i < count; i++) {
      const a = time * 0.9 + (i * TAU) / count;
      const ox = x + Math.cos(a) * h * 0.86;
      const oy = y - h * 0.08 + Math.sin(a) * h * 0.28 + Math.sin(time * 2 + i) * h * 0.05;
      const s = h * 0.075 * (1 + Math.sin(a) * 0.3);
      glint(ctx, ox, oy, s * 1.6, c.rarity === 'MYTHIC' ? '#FFD873' : c.color2, 0.95);
    }
  }
}

/**
 * One crystal specimen centred at (x, y), fitting inside a size x size box.
 * locked draws a dark mysterious silhouette.
 */
export function drawCrystal(
  ctx: CanvasRenderingContext2D, crystal: CrystalDef, x: number, y: number, size: number,
  time: number, opts?: { locked?: boolean; glow?: boolean },
): void {
  if (size <= 1) return;
  const h = size / 2;
  const px = bucket(size * dprOf(ctx));
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (opts?.locked) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 1.6 + crystal.slot);
    const tone = rgb(RARITY_COLOR[crystal.rarity]);
    orb(ctx, x, y, h * 1.02, tone, 0.28 + pulse * 0.2);
    const img = specimen(crystal, px, size, true, 'locked');
    ctx.drawImage(img, x - h, y - h, size, size);
    // motes of its colour rising from the unknown stone
    for (let i = 0; i < 4 && size > 56; i++) {
      const p = (time * 0.28 + i * 0.27 + crystal.slot * 0.13) % 1;
      glint(ctx, x + Math.sin(i * 2.4 + crystal.tier) * h * 0.62, y + h * 0.5 - p * h * 1.3,
        h * 0.075, RARITY_COLOR[crystal.rarity], Math.sin(p * Math.PI));
    }
    ctx.font = displayFont(size * 0.36);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const qy = y - h * 0.04 + Math.sin(time * 1.8 + crystal.slot) * h * 0.035;
    ctx.lineWidth = Math.max(2, size * 0.05);
    ctx.strokeStyle = alpha(INK, 0.85);
    ctx.strokeText('?', x, qy);
    ctx.fillStyle = `rgba(255,244,214,${(0.8 + pulse * 0.2).toFixed(3)})`;
    ctx.fillText('?', x, qy);
  } else {
    flourishBack(ctx, crystal, x, y, h, time, opts?.glow ?? false);
    const img = specimen(crystal, px, size, true, 'full');
    ctx.drawImage(img, x - h, y - h, size, size);
    if (size >= 56 && !reducedMotion()) sweep(ctx, crystal, img, x, y, size, time);
    flourishFront(ctx, crystal, x, y, h, reducedMotion() ? 0.2 : time);
  }
  ctx.restore();
}
