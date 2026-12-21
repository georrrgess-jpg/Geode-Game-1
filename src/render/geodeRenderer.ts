/**
 * The hero art: eight geode tiers with drop-in, teaser, mega-crack, split and mastery states.
 * Static art (shell, cut faces) is painted once into sprites; only light and motion run per frame.
 */
import type { GeodeDrawOptions, Rarity } from '../shared/types';
import { RARITY_COLOR, displayFont, INK } from '../shared/theme';
import { CRYSTALS, getTier } from '../data/catalog';
import { SPAWN_TIME } from '../game/balance';
import {
  TAU, type Ctx, type Pt, type RGB, SpriteCache, alpha, bucket, clamp, css, dprOf, easeOutBack, easeOutCubic,
  fillPoly, glint, glow, hsl, lerp, mixRgb, rays, reducedMotion, rgb, rng, strokeLine,
} from './geodeUtil';
import { type Geometry, FLOOR, MATERIALS, buildGeometry, paintShell, tracePath } from './geodeShell';
import { CAVITY, paintCutFace } from './geodeCut';
import { drawSpecimenSprite, warmSpecimen } from './crystalArt';

const shellSprites = new SpriteCache(14, 4_500_000);
const cutSprites = new SpriteCache(8, 2_000_000);
const geometries = new Map<string, Geometry>();

// Sprite box for the shell, in units of the radius.
const BOX_X = 1.3;
const BOX_TOP = 1.3;
const BOX_W = BOX_X * 2;
const BOX_H = BOX_TOP + 1.0;

// Split pose. Widest point stays inside 1.6 r, including the spring overshoot.
const HALF_SPREAD = 0.75;
const HALF_TILT = 0.11;
const BOWL_SX = 0.58;
const BOWL_SHIFT = 0.13;
const CUT_SX = 0.48;
const CUT_SY = 0.93;
/** Resting size of the specimen between the halves, in radii. */
const HERO = 1.32;

function geometry(tier: number, seed: number): Geometry {
  const key = `${tier}|${seed}`;
  let g = geometries.get(key);
  if (!g) {
    g = buildGeometry(getTier(tier).silhouette, seed);
    geometries.set(key, g);
    if (geometries.size > 24) geometries.delete(geometries.keys().next().value as string);
  }
  return g;
}

const previewSeed = (tier: number): number => tier * 7919 + 17;

const inkWidth = (r: number): number => clamp(r * 0.034, 2, 4) / r;

function shellSprite(
  ctx: Ctx, tier: number, seed: number, stars: number, r: number, locked = false,
): HTMLCanvasElement {
  const px = bucket(r * dprOf(ctx));
  const key = `${tier}|${seed}|${stars}|${px}|${locked ? 1 : 0}`;
  return shellSprites.get(key, BOX_W * px, BOX_H * px, (c) => {
    c.setTransform(px, 0, 0, px, BOX_X * px, BOX_TOP * px);
    paintShell(c, geometry(tier, seed), seed, stars, inkWidth(r));
    if (!locked) return;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-atop';
    const g = c.createLinearGradient(0, 0, c.canvas.width, c.canvas.height);
    g.addColorStop(0.15, 'rgba(78,62,120,0.95)');
    g.addColorStop(0.5, 'rgba(42,32,74,0.96)');
    g.addColorStop(0.9, 'rgba(18,12,32,0.97)');
    c.fillStyle = g;
    c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    c.globalCompositeOperation = 'source-over';
  });
}

function blitShell(ctx: Ctx, img: HTMLCanvasElement, r: number): void {
  ctx.drawImage(img, -BOX_X * r, -BOX_TOP * r, BOX_W * r, BOX_H * r);
}

// ---------- Motion ----------
interface Pose {
  dx: number;
  dy: number;
  sx: number;
  sy: number;
  rot: number;
  alpha: number;
  /** Height above the bench, for the shadow. */
  air: number;
}

/** Drop-in, teaser tremble, Mega jolt and the meteor's float. */
function pose(o: GeodeDrawOptions): Pose {
  const p: Pose = { dx: 0, dy: 0, sx: 1, sy: 1, rot: 0, alpha: 1, air: 0 };
  const calm = reducedMotion();
  const meteor = getTier(o.tier).silhouette === 'meteor';
  if (meteor) {
    const bob = Math.sin(o.time * 1.7) * 0.035;
    p.dy += (bob - 0.02) * o.r;
    p.air = 0.14 - bob;
    p.rot += Math.sin(o.time * 0.9) * 0.025;
  }
  if (o.splitAge !== null) return p;

  const fall = SPAWN_TIME * 0.5;
  const t = o.spawnAge;
  if (t < fall) {
    const k = clamp(t / fall);
    const h = (1 - k * k) * (calm ? 0.25 : 1.1);
    p.dy -= h * o.r;
    p.air += h;
    p.sx *= 1 - 0.1 * k;
    p.sy *= 1 + 0.13 * k;
    p.alpha = clamp(t / (fall * 0.45));
  } else if (t < SPAWN_TIME + 0.3) {
    const u = t - fall;
    const s = Math.exp(-u * 11) * Math.cos(u * 30) * (calm ? 0.06 : 0.2);
    p.sx *= 1 + s;
    p.sy *= 1 - s;
  } else if (o.teaser && !calm) {
    // Tremble in bursts.
    const burst = Math.pow(Math.max(0, Math.sin(o.time * 4.2)), 0.6);
    p.dx += Math.sin(o.time * 47) * 0.02 * o.r * burst;
    p.rot += Math.sin(o.time * 39) * 0.014 * burst;
  }

  if (o.hitAge !== null && o.hitAge < 0.4 && o.hitsDone > 0) {
    const amp = Math.pow(1 - o.hitAge / 0.4, 2) * (calm ? 0.25 : 1);
    p.dx += Math.sin(o.hitAge * 68) * 0.07 * o.r * amp;
    p.sx *= 1 + 0.09 * amp * Math.cos(o.hitAge * 32);
    p.sy *= 1 - 0.11 * amp * Math.cos(o.hitAge * 32);
  }
  return p;
}

/** Move to the geode centre with squash anchored on the resting line. */
function applyPose(ctx: Ctx, o: GeodeDrawOptions, p: Pose): void {
  ctx.translate(o.x + p.dx, o.y + FLOOR * o.r + p.dy);
  ctx.scale(p.sx, p.sy);
  ctx.translate(0, -FLOOR * o.r);
  if (p.rot) ctx.rotate(p.rot);
  ctx.globalAlpha *= p.alpha;
}

function contactShadow(ctx: Ctx, x: number, y: number, w: number, a: number): void {
  glow(ctx, x, y, w * 1.18, [26, 10, 30], a * 0.62, w * 0.22);
  glow(ctx, x, y, w * 0.78, [20, 6, 24], a * 0.8, w * 0.11);
}

const rainbow = (time: number, offset = 0): string => hsl(time * 90 + offset, 95, 66);

function rarityRgb(rarity: Rarity, time: number): RGB {
  if (rarity !== 'MYTHIC') return rgb(RARITY_COLOR[rarity]);
  const h = ((time * 0.25) % 1) * 6;
  const stops: RGB[] = [[255, 90, 140], [255, 176, 32], [255, 236, 90], [80, 230, 150], [80, 190, 255], [190, 110, 255]];
  const i = Math.floor(h) % 6;
  return mixRgb(stops[i]!, stops[(i + 1) % 6]!, h - Math.floor(h));
}

// ---------- Mastery effects ----------
function halo(ctx: Ctx, o: GeodeDrawOptions, a: number): void {
  const cy = o.y - o.r * 0.06;
  glow(ctx, o.x, cy, o.r * 1.5, [255, 222, 130], 0.55 * a);
  ctx.save();
  ctx.globalAlpha *= a;
  rays(ctx, o.x, cy, o.r * 1.38, 16, o.time * 0.18, (i) => (i % 2 ? '#FFF3C4' : '#FFD36B'), 0.34);
  const pulse = 1 + Math.sin(o.time * 2.2) * 0.018;
  ctx.beginPath();
  ctx.arc(o.x, cy, o.r * 1.17 * pulse, 0, TAU);
  ctx.strokeStyle = 'rgba(255,214,110,0.3)';
  ctx.lineWidth = o.r * 0.09;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,248,214,0.92)';
  ctx.lineWidth = Math.max(1.2, o.r * 0.022);
  ctx.stroke();
  ctx.restore();
}

/** Starlight specks circling a five-star geode; `front` picks the half of the orbit to draw. */
function orbit(ctx: Ctx, o: GeodeDrawOptions, front: boolean, spread = 1): void {
  for (let i = 0; i < 6; i++) {
    const a = o.time * 1.1 + (i * TAU) / 6;
    const s = Math.sin(a);
    if (s >= 0 !== front) continue;
    const tilt = i % 2 ? 0.34 : -0.28;
    const px = Math.cos(a) * o.r * 1.2 * spread;
    const py = s * o.r * 0.34 + px * tilt * 0.45;
    const x = o.x + px;
    const y = o.y - o.r * 0.05 + py;
    const size = o.r * (0.085 + 0.03 * s);
    for (let k = 1; k <= 3; k++) {
      const b = a - k * 0.11;
      const bx = Math.cos(b) * o.r * 1.2 * spread;
      ctx.beginPath();
      ctx.arc(o.x + bx, o.y - o.r * 0.05 + Math.sin(b) * o.r * 0.34 + bx * tilt * 0.45, size * 0.24 * (1 - k * 0.24), 0, TAU);
      ctx.fillStyle = `rgba(255,232,150,${0.55 - k * 0.13})`;
      ctx.fill();
    }
    glow(ctx, x, y, size * 1.6, [255, 226, 130], 0.7);
    glint(ctx, x, y, size, '#FFFDF0', 1);
  }
}

/** Little rocks circling the floating meteor. */
function satellites(ctx: Ctx, o: GeodeDrawOptions, front: boolean): void {
  const mat = MATERIALS.meteor;
  for (let i = 0; i < 3; i++) {
    const a = o.time * 0.75 + (i * TAU) / 3 + (o.seed % 7);
    const s = Math.sin(a);
    if (s >= 0 !== front) continue;
    const x = o.x + Math.cos(a) * o.r * 1.18;
    const y = o.y - o.r * 0.06 + s * o.r * 0.26 - Math.cos(a) * o.r * 0.2;
    const size = o.r * (0.085 - i * 0.016) * (1 + s * 0.2);
    const pts: Pt[] = [];
    for (let j = 0; j < 6; j++) {
      const b = a * 1.7 + (j / 6) * TAU;
      const d = size * (j % 2 ? 0.78 : 1.12);
      pts.push([x + Math.cos(b) * d, y + Math.sin(b) * d]);
    }
    fillPoly(ctx, pts, mat.light);
    fillPoly(ctx, [[x, y], pts[1]!, pts[2]!, pts[3]!], mat.base);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1, o.r * 0.018);
    ctx.beginPath();
    ctx.moveTo(pts[0]![0], pts[0]![1]);
    for (const [px, py] of pts) ctx.lineTo(px, py);
    ctx.closePath();
    ctx.stroke();
  }
}

/** Soft shimmer motes drifting up around geodes of mastery 3 and higher. */
function motes(ctx: Ctx, o: GeodeDrawOptions, colour: string, count: number): void {
  const r = rng(o.seed ^ 0x30735);
  for (let i = 0; i < count; i++) {
    const speed = 0.16 + r() * 0.14;
    const phase = (o.time * speed + r()) % 1;
    const side = r() < 0.5 ? -1 : 1;
    const x = o.x + side * o.r * (0.55 + r() * 0.6) + Math.sin(o.time * 1.3 + i * 2) * o.r * 0.06;
    const y = o.y + o.r * (0.6 - phase * 1.55);
    const a = Math.sin(phase * Math.PI);
    const s = o.r * (0.035 + r() * 0.035);
    glow(ctx, x, y, s * 2.2, rgb(colour), a * 0.55);
    glint(ctx, x, y, s, '#FFFFFF', a);
  }
}

// ---------- Cracks ----------
/** A polyline filled as a wedge that narrows from w0 to w1, so cracks taper like real fractures. */
function wedge(ctx: Ctx, pts: Pt[], w0: number, w1: number, fill: string): void {
  const n = pts.length;
  if (n < 2) return;
  const left: Pt[] = [];
  const right: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)]!;
    const b = pts[Math.min(n - 1, i + 1)]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const h = lerp(w0, w1, i / (n - 1)) / 2;
    const nx = (-(b[1] - a[1]) / len) * h;
    const ny = ((b[0] - a[0]) / len) * h;
    left.push([pts[i]![0] + nx, pts[i]![1] + ny]);
    right.push([pts[i]![0] - nx, pts[i]![1] - ny]);
  }
  fillPoly(ctx, [...left, ...right.reverse()], fill);
}

/** Dark fissure with light inside it. `tip` is the far-end width as a fraction of `width`. */
function crackPath(ctx: Ctx, pts: Pt[], colour: string, core: string, width: number, a: number, tip = 0.15): void {
  const base = ctx.globalAlpha;
  ctx.globalAlpha = base * a * 0.22;
  strokeLine(ctx, pts, colour, width * 4.2);
  ctx.globalAlpha = base * a * 0.4;
  strokeLine(ctx, pts, colour, width * 2.2);
  ctx.globalAlpha = base;
  wedge(ctx, pts, width * 2.05, width * (0.4 + tip * 1.5), INK);
  ctx.globalAlpha = base * a;
  wedge(ctx, pts, width * 1.5, width * tip, colour);
  wedge(ctx, pts, width * 0.72, width * tip * 0.2, core);
  strokeLine(ctx, pts.slice(0, Math.ceil(pts.length / 2) + 1), core, width * 0.22);
  ctx.globalAlpha = base;
}

/** Cracks are drawn in unit space, clipped to the shell. */
function withShellClip(ctx: Ctx, geo: Geometry, r: number, fn: () => void): void {
  ctx.save();
  ctx.scale(r, r);
  ctx.beginPath();
  tracePath(ctx, geo);
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  fn();
  ctx.restore();
}

function teaserCracks(ctx: Ctx, o: GeodeDrawOptions, geo: Geometry): void {
  const rarity = o.teaser!;
  const pulse = 0.72 + 0.28 * Math.sin(o.time * 7);
  const fade = clamp((o.spawnAge - SPAWN_TIME * 0.6) / 0.25);
  if (fade <= 0) return;
  withShellClip(ctx, geo, o.r, () => {
    const col = rarity === 'MYTHIC' ? rgb('#FFD36B') : rgb(RARITY_COLOR[rarity]);
    for (const [ox, oy] of geo.hubs) glow(ctx, ox, oy, 0.4, col, 0.55 * pulse * fade);
    geo.hairlines.forEach((line, i) => {
      const tint = rarity === 'MYTHIC' ? rainbow(o.time, i * 70) : RARITY_COLOR[rarity];
      crackPath(ctx, line, tint, '#FFFFFF', 0.03, pulse * fade);
    });
  });
  const p = geo.hubs[0]!;
  glint(ctx, p[0] * o.r, p[1] * o.r, o.r * 0.15, '#FFFFFF', clamp(Math.sin(o.time * 3.1) * 2 - 0.9) * fade);
}

function megaCracks(ctx: Ctx, o: GeodeDrawOptions, geo: Geometry): void {
  const stage = Math.min(2, o.hitsDone);
  if (stage <= 0) return;
  const mat = MATERIALS[geo.kind];
  const colour = o.teaser ? (o.teaser === 'MYTHIC' ? rainbow(o.time) : RARITY_COLOR[o.teaser]) : mat.energy;
  const colourRgb = o.teaser ? rarityRgb(o.teaser, o.time) : rgb(mat.energy);
  const age = o.hitAge ?? 10;
  const grow = easeOutCubic(clamp(age / 0.16));
  const flash = clamp(1 - age / 0.3);
  const pulse = 0.85 + 0.15 * Math.sin(o.time * 9);
  const width = (stage === 1 ? 0.036 : 0.062) * (1 + flash * 0.4);

  // Cracks reveal outward from where they started as each hit lands.
  const reveal = (pts: Pt[], k: number): Pt[] => {
    const n = (pts.length - 1) * clamp(k);
    const full = Math.floor(n);
    const out = pts.slice(0, full + 1);
    const a = pts[full];
    const b = pts[full + 1];
    if (a && b) out.push([lerp(a[0], b[0], n - full), lerp(a[1], b[1], n - full)]);
    return out;
  };

  withShellClip(ctx, geo, o.r, () => {
    glow(ctx, 0, -0.18, stage === 1 ? 0.55 : 0.95, colourRgb, (stage === 1 ? 0.3 : 0.4) * pulse + flash * 0.3);
    const main = stage === 1 ? geo.split.slice(0, 8) : geo.split;
    const mainK = stage === 1 ? grow : lerp(0.62, 1, grow);
    for (const b of geo.branches) {
      if (b.stage > stage) continue;
      const k = b.stage === stage ? grow : 1;
      crackPath(ctx, reveal(b.pts, k), colour, '#FFFBEA', width * 0.7, pulse, 0.1);
    }
    crackPath(ctx, reveal(main, mainK), colour, '#FFFBEA', width, pulse, stage === 1 ? 0.2 : 0.8);
    if (stage === 2) {
      // The shell is coming apart: a widening seam of light.
      const seam = geo.split.map(([x, y], i) => [x - 0.035 - (i % 3) * 0.012, y] as Pt);
      const back = geo.split.map(([x, y], i) => [x + 0.035 + (i % 2) * 0.016, y] as Pt).reverse();
      fillPoly(ctx, [...seam, ...back], alpha('#FFF6D0', 0.45 * pulse * grow));
    }
    if (flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${(flash * 0.34).toFixed(3)})`;
      ctx.fillRect(-1.3, -1.3, 2.6, 2.6);
    }
  });
  // Light bleeding past the rim on the second hit.
  if (stage === 2) {
    for (const [x, y] of [[0.02, -0.9], [-0.72, 0.02], [0.74, 0.18]] as const) {
      glint(ctx, x * o.r, y * o.r, o.r * 0.13 * (1 + Math.sin(o.time * 8 + x * 9) * 0.3), '#FFF8DC', 0.9);
    }
  }
}

/** A band of light travelling across the shell now and then. */
function gleam(ctx: Ctx, o: GeodeDrawOptions, geo: Geometry): void {
  const period = o.stars >= 4 ? 2.6 : 4.8;
  const k = ((o.time + (o.seed % 97) / 40) % period) / 0.75;
  if (k >= 1 || o.spawnAge < 0.6) return;
  const x = lerp(-1.9, 1.9, k);
  const colour = o.stars >= 4 ? [255, 228, 140] as RGB : [255, 255, 255] as RGB;
  withShellClip(ctx, geo, o.r, () => {
    ctx.rotate(0.55);
    const g = ctx.createLinearGradient(x - 0.34, 0, x + 0.34, 0);
    g.addColorStop(0, css(colour, 0));
    g.addColorStop(0.5, css(colour, o.stars >= 4 ? 0.55 : 0.3));
    g.addColorStop(1, css(colour, 0));
    ctx.fillStyle = g;
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillRect(x - 0.34, -2, 0.68, 4);
  });
}

// ---------- Split ----------
interface SplitState {
  t: number;
  /** Slide, with a springy overshoot. */
  p: number;
  /** How far the cut faces have turned to the viewer. */
  q: number;
  /** Aura strength. */
  a: number;
  miss: boolean;
  jackpot: boolean;
}

function splitState(o: GeodeDrawOptions): SplitState {
  const t = o.splitAge ?? 0;
  return {
    t,
    p: easeOutBack(clamp(t / 0.52), 1.1),
    q: easeOutCubic(clamp((t - 0.03) / 0.36)),
    a: easeOutCubic(clamp((t - 0.06) / 0.4)),
    miss: o.grade === 'MISS',
    jackpot: o.grade === 'JACKPOT',
  };
}

const AURA: Record<Rarity, { glow: number; rays: number; glints: number }> = {
  COMMON: { glow: 0.34, rays: 0, glints: 5 },
  RARE: { glow: 0.55, rays: 8, glints: 8 },
  EPIC: { glow: 0.68, rays: 12, glints: 11 },
  MYTHIC: { glow: 0.8, rays: 18, glints: 15 },
};

function splitBack(ctx: Ctx, o: GeodeDrawOptions): void {
  const s = splitState(o);
  const { x, y, r } = o;
  const floor = y + r * FLOOR;
  const air = getTier(o.tier).silhouette === 'meteor' ? 0.6 : 1;
  for (const side of [-1, 1]) contactShadow(ctx, x + side * r * HALF_SPREAD * s.p, floor, r * lerp(0.95, 0.62, s.q), 0.52 * air);
  contactShadow(ctx, x, floor, r * 0.55 * s.a, 0.5 * air);
  if (o.stars >= 5) halo(ctx, o, 0.6 * (s.miss ? 0.5 : 1));

  const rarity = o.crystal.rarity;
  const spec = AURA[rarity];
  const strength = s.a * (s.miss ? 0.45 : 1);
  const cy = y - r * 0.05;
  const colour = rarity === 'COMMON' ? mixRgb(rgb(o.crystal.color), [255, 244, 220], 0.55) : rarityRgb(rarity, o.time);
  glow(ctx, x, cy, r * (s.jackpot ? 1.75 : 1.55), colour, (spec.glow + (s.jackpot ? 0.15 : 0)) * strength);
  if (spec.rays && !s.miss) {
    const tint = css(mixRgb(colour, [255, 255, 255], 0.35));
    rays(ctx, x, cy, r * 1.58 * lerp(0.6, 1, s.a), spec.rays, o.time * 0.26,
      (i) => (rarity === 'MYTHIC' ? rainbow(o.time, i * 40) : tint), (rarity === 'RARE' ? 0.22 : 0.36) * strength);
  }
  if (s.jackpot) {
    rays(ctx, x, cy, r * 1.6 * lerp(0.5, 1, s.a), 14, -o.time * 0.5, (i) => (i % 2 ? '#FFFBE8' : '#FFD84A'), 0.46 * s.a);
  }
  if (rarity === 'MYTHIC' && !s.miss) {
    ctx.save();
    ctx.globalAlpha *= strength * 0.62;
    ctx.lineWidth = Math.max(1.2, r * 0.02);
    for (let i = 0; i < 36; i++) {
      ctx.beginPath();
      ctx.arc(x, cy, r * 1.36, (i / 36) * TAU + o.time * 0.4, ((i + 1.04) / 36) * TAU + o.time * 0.4);
      ctx.strokeStyle = rainbow(o.time, i * 10);
      ctx.stroke();
    }
    for (let i = 0; i < 6; i++) {
      const ang = o.time * 0.4 + (i / 6) * TAU;
      glint(ctx, x + Math.cos(ang) * r * 1.36, cy + Math.sin(ang) * r * 1.36, r * 0.085, '#FFFBE0', 1);
    }
    ctx.restore();
  }
}

function splitCore(ctx: Ctx, o: GeodeDrawOptions): void {
  const s = splitState(o);
  const { x, y, r } = o;
  const lit = mixRgb(rgb(o.crystal.color2), [255, 255, 255], 0.45);
  const dim = s.miss ? 0.45 : 1;
  // Light welling up out of the break.
  const column = clamp(1 - s.t / 0.6);
  glow(ctx, x, y, r * 0.55, lit, (0.45 + column * 0.5) * dim, r * 1.3);
  glow(ctx, x, y + r * 0.12, r * 0.85, mixRgb(rgb(o.crystal.color), [255, 255, 255], 0.2), 0.62 * s.a * dim);
  if (s.jackpot) glow(ctx, x, y, r * 0.95, [255, 246, 200], 0.85 * s.a);
}

const CUT_W = 2.5 * CUT_SX;
const CUT_H = 2.3;

function cutKey(ctx: Ctx, o: GeodeDrawOptions, side: -1 | 1, miss: boolean): { key: string; px: number } {
  const px = bucket(o.r * dprOf(ctx));
  return { px, key: `${o.tier}|${o.seed}|${o.crystal.id}|${o.stars}|${px}|${side}|${miss ? 1 : 0}` };
}

function cutSprite(ctx: Ctx, o: GeodeDrawOptions, geo: Geometry, side: -1 | 1, miss: boolean): HTMLCanvasElement {
  const { key, px } = cutKey(ctx, o, side, miss);
  return cutSprites.get(key, CUT_W * px, CUT_H * px, (c) => {
    c.setTransform(px, 0, 0, px, (CUT_W / 2) * px, (CUT_H / 2) * px);
    paintCutFace(c, geo, o.crystal, o.stars, o.seed + side, CUT_SX, CUT_SY, inkWidth(o.r), side, miss);
  });
}

/** Paint the split art one piece per frame while the geode waits, so the break never hitches. */
function prewarm(ctx: Ctx, o: GeodeDrawOptions, geo: Geometry): void {
  if (o.seed === previewSeed(o.tier) || o.spawnAge < SPAWN_TIME + 0.2 || (o.hitAge !== null && o.hitAge < 0.4)) return;
  for (const side of [-1, 1] as const) {
    if (!cutSprites.has(cutKey(ctx, o, side, false).key)) {
      cutSprite(ctx, o, geo, side, false);
      return;
    }
  }
  warmSpecimen(ctx, o.crystal, o.r * HERO);
}

function halfOfShell(
  ctx: Ctx, o: GeodeDrawOptions, s: SplitState, side: -1 | 1, geo: Geometry, shell: HTMLCanvasElement,
): void {
  const { r } = o;
  const q = s.q;
  ctx.save();
  ctx.translate(o.x + side * r * HALF_SPREAD * s.p, o.y + r * 0.055 * q);
  ctx.rotate(side * HALF_TILT * s.p);

  // Outer bowl: the shell turns from a clipped half into a foreshortened back.
  ctx.save();
  ctx.translate(side * r * BOWL_SHIFT * q, 0);
  ctx.scale(lerp(1, BOWL_SX, q), lerp(1, 0.95, q));
  if (q < 0.999) {
    const edge = geo.split.map(([px, py]) => [(px - side * q * 1.6) * r, py * r] as Pt);
    ctx.beginPath();
    ctx.moveTo(side * r * 2, -r * 1.6);
    for (const [px, py] of edge) ctx.lineTo(px, py);
    ctx.lineTo(side * r * 2, r * 1.4);
    ctx.closePath();
    ctx.clip();
    blitShell(ctx, shell, r);
    // Ink the broken edge while the half still shows its outer face.
    ctx.scale(r, r);
    ctx.beginPath();
    tracePath(ctx, geo);
    ctx.clip();
    strokeLine(ctx, geo.split.map(([px, py]) => [px - side * q * 1.6, py] as Pt), INK, inkWidth(r) * 2);
  } else {
    blitShell(ctx, shell, r);
  }
  ctx.restore();

  // Cut face turning into view.
  if (q > 0.02) {
    const face = cutSprite(ctx, o, geo, side, s.miss);
    ctx.save();
    ctx.scale(q, 1);
    ctx.drawImage(face, (-CUT_W / 2) * r, (-CUT_H / 2) * r, CUT_W * r, CUT_H * r);
    const pulse = 0.82 + 0.18 * Math.sin(o.time * 3 + side);
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, 0, r * 0.14, r * CUT_SX * CAVITY * 1.25, rgb(o.crystal.color),
      (s.miss ? 0.07 : s.jackpot ? 0.46 : 0.22) * pulse, r * CAVITY * 0.95);
    ctx.restore();
  }
  ctx.restore();
}

/** Little broken stones on the bench. */
function rubble(ctx: Ctx, o: GeodeDrawOptions, s: SplitState, geo: Geometry): void {
  const mat = MATERIALS[geo.kind];
  const r = rng(o.seed ^ 0xc41b);
  const count = s.miss ? 11 : 6;
  const floor = o.y + o.r * (FLOOR + 0.04);
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1;
    const tx = side * (0.14 + r() * (s.miss ? 1.25 : 0.62));
    const size = o.r * (0.035 + r() * 0.055) * (s.miss ? 1.15 : 1);
    const k = clamp(s.t / (0.3 + r() * 0.18));
    const x = o.x + tx * o.r * easeOutCubic(k);
    const y = lerp(o.y, floor + (r() - 0.5) * o.r * 0.1, k * k) - Math.sin(k * Math.PI) * o.r * 0.34;
    const spin = r() * TAU + (1 - k) * 5 * side;
    const pts: Pt[] = [];
    for (let j = 0; j < 5; j++) {
      const a = spin + (j / 5) * TAU;
      const d = size * (0.7 + r() * 0.5);
      pts.push([x + Math.cos(a) * d, y + Math.sin(a) * d * 0.75]);
    }
    fillPoly(ctx, pts, mat.base);
    fillPoly(ctx, [pts[2]!, pts[3]!, pts[4]!], mat.light);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1, o.r * 0.018);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(pts[0]![0], pts[0]![1]);
    for (const [px, py] of pts) ctx.lineTo(px, py);
    ctx.closePath();
    ctx.stroke();
  }
}

/** Twinkle positions around the opened geode, in radius units. */
const SPARKS: Array<[number, number]> = [
  [-0.34, -0.66], [0.42, -0.5], [0.08, -0.94], [-1.02, -0.62], [1.12, -0.44], [-0.6, 0.2], [0.64, 0.3],
  [-1.34, -0.1], [1.36, 0.06], [0.24, 0.02], [-0.2, -0.22], [0.9, -0.86], [-0.82, -0.94], [0.54, -1.08], [-0.46, -1.12],
];

function splitFront(ctx: Ctx, o: GeodeDrawOptions, pz: Pose): void {
  const s = splitState(o);
  const geo = geometry(o.tier, o.seed);
  const shell = shellSprite(ctx, o.tier, o.seed, o.stars, o.r);
  const { x, y, r } = o;
  ctx.save();
  ctx.translate(0, pz.dy);
  halfOfShell(ctx, o, s, -1, geo, shell);
  halfOfShell(ctx, o, s, 1, geo, shell);

  // The specimen pops up out of the heart of the stone.
  const c = clamp((s.t - 0.08) / 0.46);
  if (c > 0) {
    const scale = easeOutBack(c, 2.3);
    const bob = Math.sin(o.time * 2.1) * r * 0.016 * clamp(s.t - 0.6);
    const size = r * HERO * (s.miss ? 0.9 : s.jackpot ? 1.07 : 1) * scale;
    const cy = lerp(y + r * 0.45, y + r * 0.12, easeOutCubic(c)) + bob;
    const lit = mixRgb(rgb(o.crystal.color2), [255, 255, 255], 0.35);
    glow(ctx, x, cy - size * 0.05, size * 0.52, lit, (s.miss ? 0.2 : 0.6) * c);
    drawSpecimenSprite(ctx, o.crystal, x, cy, size, r * HERO, s.miss);
  }
  rubble(ctx, o, s, geo);

  // Sparkle glints.
  const spec = AURA[o.crystal.rarity];
  const count = s.miss ? 2 : Math.min(SPARKS.length, Math.round(spec.glints * (s.jackpot ? 1.5 : 1)) + (o.stars >= 2 ? 1 : 0));
  const appear = clamp((s.t - 0.22) / 0.2);
  for (let i = 0; i < count; i++) {
    const [sx, sy] = SPARKS[i]!;
    const wave = Math.sin(o.time * 3.3 + i * 2.4);
    const a = clamp(wave * 0.9 + 0.35) * appear;
    const tint = o.crystal.rarity === 'MYTHIC' && i % 2 ? rainbow(o.time, i * 50) : i % 3 === 0 ? '#FFF2B0' : '#FFFFFF';
    glint(ctx, x + sx * r, y + sy * r, r * (i % 3 === 0 ? 0.12 : 0.078) * (0.6 + a * 0.5), tint, a);
  }

  // The instant of the break.
  const flash = clamp(1 - s.t / 0.2);
  if (flash > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, x, y, r * 0.34 * (1 + s.t * 4), [255, 244, 214], flash, r * 1.4);
    glint(ctx, x, y - r * 0.2, r * 0.9 * (0.5 + s.t * 3), '#FFF8E0', flash);
    ctx.restore();
  }
  if (o.stars >= 3 && !s.miss) motes(ctx, o, MATERIALS[geo.kind].energy, 6);
  if (o.stars >= 5) orbit(ctx, o, true, 1.2);
  ctx.restore();
}

// ---------- Public layers ----------
/** Contact shadow, aura/halo and anything behind the crystal core (including back shell halves). */
export function drawGeodeBack(ctx: CanvasRenderingContext2D, o: GeodeDrawOptions): void {
  ctx.save();
  if (o.splitAge !== null) {
    splitBack(ctx, o);
    ctx.restore();
    return;
  }
  const p = pose(o);
  const { x, y, r } = o;
  const floor = y + r * FLOOR;
  const near = clamp(1 - p.air * 0.8);
  if (o.stars >= 5) {
    halo(ctx, o, p.alpha);
    orbit(ctx, o, false);
  }
  if (o.hitsNeeded > 1) {
    // Mega-Geode: a heavy golden aura.
    const pulse = 0.5 + 0.5 * Math.sin(o.time * 3.2);
    glow(ctx, x, y - r * 0.05, r * (1.42 + pulse * 0.08), [255, 168, 40], (0.5 + pulse * 0.2) * p.alpha);
    ctx.save();
    ctx.globalAlpha *= p.alpha;
    rays(ctx, x, y - r * 0.05, r * 1.4, 10, -o.time * 0.3, () => '#FFC14D', 0.2);
    ctx.restore();
  }
  if (o.stars >= 2 && o.stars < 5) {
    const mat = MATERIALS[getTier(o.tier).silhouette];
    glow(ctx, x, y - r * 0.04, r * 1.36, rgb(mat.energy), (0.14 + o.stars * 0.07) * p.alpha);
  }
  if (o.fever) glow(ctx, x, y, r * 1.35, [255, 196, 50], 0.42);
  if (o.teaser) {
    const pulse = 0.6 + 0.4 * Math.sin(o.time * 7);
    glow(ctx, x, y, r * 1.34, rarityRgb(o.teaser, o.time), 0.46 * pulse * p.alpha);
  }
  if (getTier(o.tier).silhouette === 'meteor' && o.spawnAge > SPAWN_TIME) satellites(ctx, o, false);
  contactShadow(ctx, x + p.dx, floor, r * lerp(0.5, 1, near), 0.62 * lerp(0.3, 1, near));

  // Dust kicked up as it lands.
  const u = o.spawnAge - SPAWN_TIME * 0.5;
  if (u > 0 && u < 0.36 && getTier(o.tier).silhouette !== 'meteor') {
    const k = u / 0.36;
    for (let i = 0; i < 12; i++) {
      const side = i % 2 ? 1 : -1;
      const n = i >> 1;
      const reach = r * (0.62 + n * 0.12 + easeOutCubic(k) * (0.22 + n * 0.035));
      const rise = r * (0.04 + ((n * 7) % 5) * 0.028) * (0.4 + k);
      glow(ctx, x + side * Math.min(reach, r * 1.42), floor - rise,
        r * (0.1 + ((n * 3) % 4) * 0.028 + k * 0.1), [244, 220, 184], (0.72 - n * 0.06) * (1 - k));
    }
  }
  ctx.restore();
}

/** The crystal cavern revealed by the split. */
export function drawGeodeCore(ctx: CanvasRenderingContext2D, o: GeodeDrawOptions): void {
  if (o.splitAge === null) return;
  ctx.save();
  splitCore(ctx, o);
  ctx.restore();
}

/** Intact shell with cracks, or the front/split halves. */
export function drawGeodeFront(ctx: CanvasRenderingContext2D, o: GeodeDrawOptions): void {
  const p = pose(o);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (o.splitAge !== null) {
    splitFront(ctx, o, p);
    ctx.restore();
    return;
  }
  const geo = geometry(o.tier, o.seed);
  const shell = shellSprite(ctx, o.tier, o.seed, o.stars, o.r);
  ctx.save();
  applyPose(ctx, o, p);
  blitShell(ctx, shell, o.r);
  gleam(ctx, o, geo);
  if (o.teaser && o.hitsDone === 0) teaserCracks(ctx, o, geo);
  megaCracks(ctx, o, geo);
  ctx.restore();
  if (geo.kind === 'meteor' && o.spawnAge > SPAWN_TIME) satellites(ctx, o, true);
  if (o.stars >= 3) motes(ctx, o, MATERIALS[geo.kind].energy, o.stars >= 5 ? 9 : 7);
  if (o.stars >= 5) orbit(ctx, o, true);
  ctx.restore();
  prewarm(ctx, o, geo);
}

/** Standalone portrait of a tier's geode for menus and reveal cards. Fits within radius r. */
export function drawGeodePreview(
  ctx: CanvasRenderingContext2D, tier: number, x: number, y: number, r: number, stars: number,
  time: number, opts?: { open?: boolean; locked?: boolean },
): void {
  const def = getTier(tier);
  const seed = previewSeed(def.tier);
  const s = clamp(Math.round(stars) || 1, 1, 5);
  if (opts?.locked) {
    const rr = r * 0.9;
    ctx.save();
    const pulse = 0.5 + 0.5 * Math.sin(time * 1.6 + tier);
    glow(ctx, x, y, r, [140, 112, 220], 0.34 + pulse * 0.14);
    contactShadow(ctx, x, y + rr * FLOOR, rr * 0.9, 0.5);
    ctx.translate(x, y);
    blitShell(ctx, shellSprite(ctx, def.tier, seed, 1, rr, true), rr);
    glow(ctx, 0, -rr * 0.05, rr * 0.55, [190, 160, 255], 0.4);
    ctx.font = displayFont(r * 0.82);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const qy = Math.sin(time * 1.8 + tier) * r * 0.03;
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, r * 0.1);
    ctx.strokeStyle = alpha(INK, 0.85);
    ctx.strokeText('?', 0, qy);
    ctx.fillStyle = `rgba(232,220,255,${(0.76 + pulse * 0.22).toFixed(3)})`;
    ctx.fillText('?', 0, qy);
    ctx.restore();
    return;
  }
  const open = opts?.open ?? false;
  const rr = open ? r * 0.62 : r * (s >= 5 ? 0.72 : s >= 2 ? 0.82 : 0.9);
  const crystal = CRYSTALS.find((c) => c.tier === def.tier && c.slot === 4) ?? CRYSTALS[0]!;
  const o: GeodeDrawOptions = {
    x, y: y + (open ? r * 0.08 : r * 0.02), r: rr, tier: def.tier, stars: s, seed, crystal, time,
    spawnAge: 30, teaser: null, hitsDone: 0, hitsNeeded: 1, hitAge: null,
    splitAge: open ? 30 : null, grade: open ? 'PERFECT' : null, fever: false,
  };
  drawGeodeBack(ctx, o);
  drawGeodeCore(ctx, o);
  drawGeodeFront(ctx, o);
}
