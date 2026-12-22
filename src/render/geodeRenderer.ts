/**
 * The hero art: eight places, four rarity dressings and the golden geode, with drop-in,
 * tremble, Mega-Geode and split states. Static art is painted once into sprites; only light
 * and motion run per frame.
 */
import type { CrystalDef, GeodeDrawOptions, Rarity } from '../shared/types';
import { displayFont, INK } from '../shared/theme';
import { CRYSTALS, getTier } from '../data/catalog';
import { SPAWN_TIME } from '../game/balance';
import {
  TAU, type Ctx, type Pt, type RGB, SpriteCache, alpha, bucket, clamp, css, dprOf, easeOutBack, easeOutCubic,
  fillPoly, glint, glow, hsl, lerp, mixRgb, orb, reducedMotion, rgb, rng, strokeLine,
} from './geodeUtil';
import {
  type Geometry, type Material, FLOOR, GOLD, MATERIALS, buildGeometry, inkOutline, metalVein, paintRock,
  paintShade, rockCells, speckle, tracePath, wander, wedge,
} from './geodeShell';
import { LOOKS, obsidianCracks } from './geodeDetail';
import {
  type Dressing, PRISM, TONES, buildDressing, mythicOrbit, paintRarityBack, paintRarityFace, paintRarityFront,
  paintRarityGlow, rarityLive,
} from './geodeRarity';
import { CAVITY, paintBurst, paintCutFace } from './geodeCut';
import { drawSpecimenSprite, warmSpecimen } from './crystalArt';

const shellSprites = new SpriteCache(24, 4_500_000);
const glowSprites = new SpriteCache(12, 1_200_000);
const cutSprites = new SpriteCache(10, 2_600_000);
const geometries = new Map<string, Geometry>();
const dressings = new Map<string, Dressing>();

// Sprite box for the shell, in units of the radius.
const BOX_X = 1.5;
const BOX_TOP = 1.55;
const BOX_W = BOX_X * 2;
const BOX_H = BOX_TOP + 1.04;

// Split pose. Widest point stays about 1.6 r, including the spring overshoot.
const HALF_SPREAD = 0.73;
const HALF_TILT = 0.11;
const BOWL_SX = 0.58;
const BOWL_SHIFT = 0.11;
const CUT_SX = 0.5;
const CUT_SY = 0.96;
/** Resting size of the specimen between the halves, in radii. */
const HERO = 1.32;
/** Unit of the erupting cluster, in radii. */
const BURST = 1.2;

interface Look {
  tier: number;
  seed: number;
  stars: number;
  rarity: Rarity;
  golden: boolean;
}

const lookOf = (o: GeodeDrawOptions): Look => ({
  tier: o.tier, seed: o.seed, stars: o.stars, rarity: o.rarity ?? o.teaser ?? 'COMMON', golden: o.golden ?? false,
});

function remember<T>(map: Map<string, T>, key: string, make: () => T): T {
  let v = map.get(key);
  if (v === undefined) {
    v = make();
    map.set(key, v);
    if (map.size > 32) map.delete(map.keys().next().value as string);
  }
  return v;
}

const geometry = (tier: number, seed: number): Geometry =>
  remember(geometries, `${tier}|${seed}`, () => buildGeometry(getTier(tier).silhouette, getTier(tier).tier, seed));

const dressing = (l: Look): Dressing =>
  remember(dressings, `${l.tier}|${l.seed}|${l.rarity}`, () => buildDressing(geometry(l.tier, l.seed), l.seed, l.rarity));

const materialOf = (l: Look): Material => (l.golden ? GOLD : MATERIALS[getTier(l.tier).silhouette]);

const previewSeed = (tier: number): number => tier * 7919 + 17;

const inkWidth = (r: number): number => clamp(r * 0.034, 2, 4.2) / r;

// ---------- Static shell ----------
/** Engraved gold in place of the tier's surface. */
function gilding(ctx: Ctx, r: () => number): void {
  for (let i = 0; i < 5; i++) {
    const v = wander(r, -1.0 + r() * 0.5, -0.6 + i * 0.3, -0.2 + (r() - 0.5) * 0.5, 7, 0.24, 0.7);
    metalVein(ctx, v, 0.026);
  }
  speckle(ctx, r, 130, ['#FFF6B8', '#FFD84A', 'rgba(150,80,0,0.6)'], 0.005, 0.022);
  for (let i = 0; i < 9; i++) glint(ctx, (r() - 0.5) * 1.4, (r() - 0.6) * 1.3, 0.05 + r() * 0.07, '#FFFFFF', 1);
}

/** A sunburst star struck into the face of a plain golden geode. */
function emblem(ctx: Ctx): void {
  const star = (k: number): Pt[] => Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * TAU - Math.PI / 2;
    const d = k * (i % 2 ? 0.45 : i % 4 ? 0.7 : 1);
    return [Math.cos(a) * d, 0.04 + Math.sin(a) * d] as Pt;
  });
  glow(ctx, 0, 0.04, 0.55, [255, 250, 200], 0.8);
  fillPoly(ctx, star(0.4).map(([x, y]) => [x + 0.018, y + 0.026] as Pt), '#8A4B0A');
  const pts = star(0.4);
  for (let i = 0; i < 16; i++) fillPoly(ctx, [[0, 0.04], pts[i]!, pts[(i + 1) % 16]!], i % 2 ? '#FFD84A' : '#FFF8C4');
  strokeLine(ctx, [...pts, pts[0]!], '#9A5608', 0.022);
}

function goldFront(ctx: Ctx, r: () => number, lw: number): void {
  // Nuggets and coins spilled at its feet.
  for (const [x, y, s] of [[-0.82, FLOOR - 0.02, 0.1], [-0.64, FLOOR + 0.03, 0.065], [0.76, FLOOR - 0.01, 0.085], [0.93, FLOOR + 0.03, 0.055]] as const) {
    const pts: Pt[] = Array.from({ length: 7 }, (_, i) => {
      const a = (i / 7) * TAU;
      const d = s * (0.8 + r() * 0.4);
      return [x + Math.cos(a) * d * 1.2, y + Math.sin(a) * d * 0.85] as Pt;
    });
    fillPoly(ctx, pts, '#E09A0C');
    fillPoly(ctx, [pts[3]!, pts[4]!, pts[5]!, pts[6]!, [x, y]], '#FFD640');
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw * 0.75;
    ctx.beginPath();
    ctx.moveTo(pts[0]![0], pts[0]![1]);
    for (const [px, py] of pts) ctx.lineTo(px, py);
    ctx.closePath();
    ctx.stroke();
    glint(ctx, x - s * 0.3, y - s * 0.4, s * 0.7, '#FFFFFF', 1);
  }
}

function paintShell(ctx: Ctx, l: Look, lw: number): void {
  const geo = geometry(l.tier, l.seed);
  const look = LOOKS[geo.kind];
  const mat = materialOf(l);
  const dress = dressing(l);
  const seq = (salt: number): (() => number) => rng(l.seed ^ salt);

  if (!l.golden) look.back?.(ctx, geo, seq(0x2b1), lw);
  paintRarityBack(ctx, geo, dress, lw);

  ctx.save();
  ctx.beginPath();
  tracePath(ctx, geo);
  ctx.fillStyle = mat.base;
  ctx.fill();
  ctx.clip();
  const style = l.golden ? { cells: 22, rough: 0.55, facet: 0.92, bevel: 1.2 } : look.rock;
  const cells = rockCells(geo, seq(0x51f15e), style);
  paintRock(ctx, geo, mat, cells, style);
  if (l.golden) gilding(ctx, seq(0x77));
  else look.face(ctx, geo, seq(0xface), lw);
  paintShade(ctx, geo, l.golden ? '#FFFCE0' : look.rim, l.golden ? '#FFE066' : look.bounce, l.golden ? 0.42 : 1);
  if (l.golden && l.rarity === 'COMMON') emblem(ctx);
  paintRarityFace(ctx, geo, dress, l.seed, lw, l.golden);
  // Polish: sharp catch-lights on the brightest planes. Mastery adds more.
  const bright = cells.filter((c) => c.seed[1] < 0.1 && c.seed[0] < 0.2).sort((a, b) => b.k - a.k);
  const shines = l.golden ? 4 : l.stars >= 3 ? 4 : l.stars >= 2 ? 3 : 2;
  for (let i = 0; i < shines; i++) {
    const c = bright[i];
    if (c) glint(ctx, c.seed[0] - 0.05, c.seed[1] - 0.07, i ? 0.06 : 0.12, '#FFFFFF', i ? 0.85 : 1);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.beginPath();
  ctx.ellipse(-0.47, -0.45, 0.095, 0.032, -0.68, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-0.57, -0.33, 0.018, 0, TAU);
  ctx.fill();
  ctx.restore();

  inkOutline(ctx, geo, lw);
  if (l.golden) goldFront(ctx, seq(0x90), lw);
  else look.front?.(ctx, geo, seq(0xf40), lw);
  paintRarityFront(ctx, geo, dress, l.seed, lw);
}

function shellSprite(ctx: Ctx, l: Look, r: number, locked = false): HTMLCanvasElement {
  const px = bucket(r * dprOf(ctx));
  const key = `${l.tier}|${l.seed}|${l.stars}|${l.rarity}|${l.golden ? 1 : 0}|${px}|${locked ? 1 : 0}`;
  return shellSprites.get(key, BOX_W * px, BOX_H * px, (c) => {
    c.setTransform(px, 0, 0, px, BOX_X * px, BOX_TOP * px);
    paintShell(c, l, inkWidth(r));
    if (!locked) return;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-atop';
    const g = c.createLinearGradient(0, 0, c.canvas.width, c.canvas.height);
    g.addColorStop(0.15, 'rgba(78,62,120,0.94)');
    g.addColorStop(0.5, 'rgba(42,32,74,0.95)');
    g.addColorStop(0.9, 'rgba(18,12,32,0.97)');
    c.fillStyle = g;
    c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    c.globalCompositeOperation = 'source-over';
  });
}

const blit = (ctx: Ctx, img: HTMLCanvasElement, r: number): void => {
  ctx.drawImage(img, -BOX_X * r, -BOX_TOP * r, BOX_W * r, BOX_H * r);
};

/** The light-giving parts of a shell, painted at half size: it is soft anyway. */
function glowSprite(ctx: Ctx, l: Look, r: number): HTMLCanvasElement | null {
  const kind = getTier(l.tier).silhouette;
  const lava = kind === 'obsidian' && !l.golden;
  if (l.rarity === 'COMMON' && !lava) return null;
  const px = Math.max(16, Math.round(bucket(r * dprOf(ctx)) / 2));
  return glowSprites.get(`${l.tier}|${l.seed}|${l.rarity}|${l.golden ? 1 : 0}|${px}`, BOX_W * px, BOX_H * px, (c) => {
    c.setTransform(px, 0, 0, px, BOX_X * px, BOX_TOP * px);
    const geo = geometry(l.tier, l.seed);
    if (lava) {
      for (const v of obsidianCracks(rng(l.seed ^ 0xface))) {
        strokeLine(c, v, 'rgba(255,90,10,0.3)', 0.15);
        strokeLine(c, v, 'rgba(255,170,40,0.55)', 0.06);
      }
    }
    paintRarityGlow(c, geo, dressing(l), l.seed);
  });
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

/** Drop-in, rarity tremble, Mega jolt and the meteor's float. */
function pose(o: GeodeDrawOptions): Pose {
  const p: Pose = { dx: 0, dy: 0, sx: 1, sy: 1, rot: 0, alpha: 1, air: 0 };
  const calm = reducedMotion();
  if (getTier(o.tier).silhouette === 'meteor') {
    const bob = Math.sin(o.time * 1.7) * 0.035;
    p.dy += (bob - 0.03) * o.r;
    p.air = 0.15 - bob;
    p.rot += Math.sin(o.time * 0.9) * 0.025;
  }
  if (o.splitAge !== null) return p;

  const fall = SPAWN_TIME * 0.5;
  const t = o.spawnAge;
  const l = lookOf(o);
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
  } else if (!calm && (l.golden || l.rarity === 'EPIC' || l.rarity === 'MYTHIC')) {
    // Something inside wants out: a short shudder now and then.
    const burst = Math.pow(Math.max(0, Math.sin(o.time * 2.6)), 6);
    p.dx += Math.sin(o.time * 47) * 0.018 * o.r * burst;
    p.rot += Math.sin(o.time * 39) * 0.012 * burst;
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
  orb(ctx, x, y, w * 1.2, [26, 10, 30], a * 0.62, w * 0.23);
  orb(ctx, x, y, w * 0.8, [20, 6, 24], a * 0.8, w * 0.12);
}

const rainbow = (time: number, offset = 0): string => hsl(time * 90 + offset, 95, 66);

const GOLD_GLOW: RGB = [255, 196, 40];

/** Flat beams of light turning behind the stone. */
function beams(ctx: Ctx, x: number, y: number, radius: number, count: number, spin: number, color: (i: number) => string, a: number): void {
  if (a <= 0.01) return;
  const prev = ctx.globalAlpha;
  const half = (Math.PI / count) * 0.4;
  for (let i = 0; i < count; i++) {
    const ang = spin + (i * TAU) / count;
    const len = radius * (i % 2 ? 0.8 : 1);
    ctx.fillStyle = color(i);
    for (const [k, w, s] of [[1, 1, 0.5], [0.74, 0.55, 0.9]] as const) {
      ctx.globalAlpha = prev * a * s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang - half * w) * len * k, y + Math.sin(ang - half * w) * len * k);
      ctx.lineTo(x + Math.cos(ang + half * w) * len * k, y + Math.sin(ang + half * w) * len * k);
      ctx.fill();
    }
  }
  ctx.globalAlpha = prev;
}

/** The light a dressed geode gives off behind itself. */
function aura(ctx: Ctx, o: GeodeDrawOptions, l: Look, a: number): void {
  const { x, r, time } = o;
  const y = o.y - r * 0.05;
  const calm = reducedMotion();
  const pulse = calm ? 0.6 : 0.5 + 0.5 * Math.sin(time * 2.4);
  if (l.golden) {
    orb(ctx, x, y, r * (1.6 + pulse * 0.08), GOLD_GLOW, (0.62 + pulse * 0.16) * a);
    beams(ctx, x, y, r * 1.55, 9, time * 0.22, (i) => (i % 2 ? '#FFF3B0' : '#FFC52E'), 0.24 * a);
  }
  if (l.rarity === 'RARE') {
    orb(ctx, x, y, r * (1.42 + pulse * 0.06), TONES.RARE.glow, (0.5 + pulse * 0.18) * a);
  } else if (l.rarity === 'EPIC') {
    orb(ctx, x, y, r * (1.62 + pulse * 0.1), TONES.EPIC.glow, (0.6 + pulse * 0.2) * a);
    orb(ctx, x, y + r * 0.75, r * 1.25, TONES.EPIC.glow, 0.5 * a, r * 0.32);
  } else if (l.rarity === 'MYTHIC') {
    beams(ctx, x, y, r * 1.65, 10, time * 0.26, (i) => (i % 3 === 0 ? '#FFFBE0' : '#FFC52E'), (0.34 + pulse * 0.08) * a);
    beams(ctx, x, y, r * 1.4, 5, -time * 0.4, (i) => rainbow(time, i * 70), 0.24 * a);
    orb(ctx, x, y, r * (1.48 + pulse * 0.1), TONES.MYTHIC.glow, (0.72 + pulse * 0.18) * a);
    orb(ctx, x, y + r * 0.78, r * 1.3, [255, 220, 110], 0.6 * a, r * 0.34);
  }
}

/** Mastery shows as a ring of light on the bench, never competing with the rarity. */
function masteryRing(ctx: Ctx, o: GeodeDrawOptions, a: number): void {
  if (o.stars < 3) return;
  const { x, r, time } = o;
  const y = o.y + r * (FLOOR + 0.01);
  const gold = o.stars >= 4;
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.beginPath();
  ctx.ellipse(x, y, r * 1.18, r * 0.19, 0, 0, TAU);
  ctx.strokeStyle = gold ? 'rgba(255,200,70,0.35)' : 'rgba(190,220,255,0.32)';
  ctx.lineWidth = r * 0.09;
  ctx.stroke();
  ctx.strokeStyle = gold ? '#FFE38A' : '#E2F0FF';
  ctx.lineWidth = Math.max(1, r * 0.02);
  ctx.stroke();
  const pips = o.stars >= 5 ? 6 : o.stars >= 4 ? 4 : 0;
  for (let i = 0; i < pips; i++) {
    const t = time * 0.55 + (i * TAU) / pips;
    glint(ctx, x + Math.cos(t) * r * 1.18, y + Math.sin(t) * r * 0.19, r * (0.075 + Math.sin(t) * 0.02), '#FFFBE4', 1);
  }
  ctx.restore();
}

/** Little rocks circling the floating meteor. */
function satellites(ctx: Ctx, o: GeodeDrawOptions, front: boolean): void {
  const mat = MATERIALS.meteor;
  for (let i = 0; i < 3; i++) {
    const a = o.time * 0.75 + (i * TAU) / 3 + (o.seed % 7);
    const s = Math.sin(a);
    if (s >= 0 !== front) continue;
    const x = o.x + Math.cos(a) * o.r * 1.24;
    const y = o.y - o.r * 0.06 + s * o.r * 0.28 - Math.cos(a) * o.r * 0.24;
    const size = o.r * (0.085 - i * 0.016) * (1 + s * 0.2);
    const pts: Pt[] = Array.from({ length: 6 }, (_, j) => {
      const b = a * 1.7 + (j / 6) * TAU;
      const d = size * (j % 2 ? 0.78 : 1.12);
      return [x + Math.cos(b) * d, y + Math.sin(b) * d] as Pt;
    });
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

/** Embers, frost motes and star dust that drift off the hotter and higher places. */
function tierMotes(ctx: Ctx, o: GeodeDrawOptions): void {
  if (o.tier < 4 || reducedMotion() || o.golden) return;
  const colour = rgb(MATERIALS[getTier(o.tier).silhouette].energy);
  const r = rng(o.seed ^ 0x30735);
  const count = o.tier === 6 || o.tier === 8 ? 6 : 4;
  for (let i = 0; i < count; i++) {
    const speed = 0.14 + r() * 0.14;
    const phase = (o.time * speed + r()) % 1;
    const side = r() < 0.5 ? -1 : 1;
    const x = o.x + side * o.r * (0.6 + r() * 0.55) + Math.sin(o.time * 1.3 + i * 2) * o.r * 0.06;
    const y = o.y + o.r * (o.tier === 5 ? -0.8 + phase * 1.55 : 0.65 - phase * 1.55);
    const a = Math.sin(phase * Math.PI);
    const s = o.r * (0.022 + r() * 0.025);
    orb(ctx, x, y, s * 3, colour, a * 0.75);
    glint(ctx, x, y, s, '#FFFFFF', a * 0.85);
  }
}

// ---------- Cracks and bands ----------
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

/** Draw in unit space, clipped to the shell. */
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

/** Iron straps holding a Mega-Geode together. Each hit snaps one. */
function megaBands(ctx: Ctx, o: GeodeDrawOptions, geo: Geometry): void {
  if (o.hitsNeeded <= 1) return;
  const straps: Array<[number, number, number, number, number]> = [
    [-1.2, -0.5, 1.2, 0.44, 0.02], [-1.2, 0.42, 1.2, -0.46, -0.02],
  ];
  withShellClip(ctx, geo, o.r, () => {
    straps.forEach(([x0, y0, x1, y1, bow], i) => {
      if (o.hitsDone > 1 - i) return;
      const mx = (x0 + x1) / 2;
      const my = (y0 + y1) / 2 + bow + 0.14;
      const path = (dy: number, col: string, w: number): void => {
        ctx.beginPath();
        ctx.moveTo(x0, y0 + dy);
        ctx.quadraticCurveTo(mx, my + dy, x1, y1 + dy);
        ctx.strokeStyle = col;
        ctx.lineWidth = w;
        ctx.stroke();
      };
      path(0.02, INK, 0.19);
      path(0, '#5C6478', 0.14);
      path(-0.035, '#B9C2D6', 0.035);
      for (let k = 1; k < 8; k++) {
        const t = k / 8;
        const u = 1 - t;
        const x = u * u * x0 + 2 * u * t * mx + t * t * x1;
        const y = u * u * y0 + 2 * u * t * my + t * t * y1;
        ctx.beginPath();
        ctx.arc(x, y, 0.036, 0, TAU);
        ctx.fillStyle = '#FFD24A';
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 0.016;
        ctx.stroke();
      }
    });
  });
}

function megaCracks(ctx: Ctx, o: GeodeDrawOptions, l: Look, geo: Geometry): void {
  const stage = Math.min(2, o.hitsDone);
  if (stage <= 0) return;
  const tone = l.golden ? GOLD_GLOW : l.rarity === 'COMMON' ? rgb(materialOf(l).energy) : TONES[l.rarity].glow;
  const colour = css(tone);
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
    glow(ctx, 0, -0.1, stage === 1 ? 0.55 : 0.95, tone, (stage === 1 ? 0.35 : 0.45) * pulse + flash * 0.3);
    const main = stage === 1 ? geo.split.slice(0, 9) : geo.split;
    const mainK = stage === 1 ? grow : lerp(0.66, 1, grow);
    for (const b of geo.branches) {
      if (b.stage > stage) continue;
      crackPath(ctx, reveal(b.pts, b.stage === stage ? grow : 1), colour, '#FFFBEA', width * 0.7, pulse, 0.1);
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
  if (stage === 2) {
    for (const [x, y] of [[0.02, -0.82], [-0.68, 0.02], [0.7, 0.18]] as const) {
      glint(ctx, x * o.r, y * o.r, o.r * 0.13 * (1 + Math.sin(o.time * 8 + x * 9) * 0.3), '#FFF8DC', 0.9);
    }
  }
}

/** A band of light travelling across the shell now and then. */
function gleam(ctx: Ctx, o: GeodeDrawOptions, l: Look, geo: Geometry): void {
  if (reducedMotion() || o.spawnAge < 0.6) return;
  const period = l.golden ? 2.2 : o.stars >= 4 ? 3 : 5.2;
  const k = ((o.time + (o.seed % 97) / 40) % period) / 0.7;
  if (k >= 1) return;
  const x = lerp(-1.7, 1.7, k);
  const colour: RGB = l.golden || o.stars >= 4 ? [255, 234, 150] : [255, 255, 255];
  withShellClip(ctx, geo, o.r, () => {
    ctx.rotate(0.55);
    const g = ctx.createLinearGradient(x - 0.3, 0, x + 0.3, 0);
    g.addColorStop(0, css(colour, 0));
    g.addColorStop(0.5, css(colour, l.golden ? 0.7 : 0.34));
    g.addColorStop(1, css(colour, 0));
    ctx.fillStyle = g;
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillRect(x - 0.3, -1.6, 0.6, 3.2);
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

const RANK: Record<Rarity, number> = { COMMON: 0, RARE: 1, EPIC: 2, MYTHIC: 3 };
/** How the light escalates with rarity. */
const BLAZE = [
  { glow: 0.42, size: 1.5, rays: 0, sparks: 5, chips: 6, pillar: 0 },
  { glow: 0.62, size: 1.65, rays: 8, sparks: 8, chips: 9, pillar: 0.5 },
  { glow: 0.78, size: 1.8, rays: 12, sparks: 11, chips: 13, pillar: 0.7 },
  { glow: 0.92, size: 1.95, rays: 18, sparks: 15, chips: 18, pillar: 0.95 },
];

function splitTone(o: GeodeDrawOptions): RGB {
  const rarity = o.crystal.rarity;
  if (o.golden) return GOLD_GLOW;
  return rarity === 'COMMON' ? mixRgb(rgb(o.crystal.color), [255, 236, 196], 0.55) : TONES[rarity].glow;
}

function splitBack(ctx: Ctx, o: GeodeDrawOptions): void {
  const s = splitState(o);
  const { x, y, r, time } = o;
  const floor = y + r * FLOOR;
  const air = getTier(o.tier).silhouette === 'meteor' ? 0.6 : 1;
  for (const side of [-1, 1]) contactShadow(ctx, x + side * r * HALF_SPREAD * s.p, floor, r * lerp(0.95, 0.62, s.q), 0.52 * air);
  contactShadow(ctx, x, floor, r * 0.55 * s.a, 0.5 * air);
  masteryRing(ctx, o, s.a);

  const rank = o.golden ? Math.max(2, RANK[o.crystal.rarity]) : RANK[o.crystal.rarity];
  const spec = BLAZE[rank]!;
  const mythic = o.crystal.rarity === 'MYTHIC';
  const strength = s.a * (s.miss ? 0.45 : 1);
  const cy = y - r * 0.08;
  const colour = splitTone(o);
  orb(ctx, x, cy, r * spec.size * (s.jackpot ? 1.1 : 1), colour, (spec.glow + (s.jackpot ? 0.12 : 0)) * strength);
  if (s.miss) return;
  if (spec.pillar) {
    const flare = 1 + clamp(1 - s.t / 0.5) * 0.7;
    orb(ctx, x, y - r * 0.5, r * 0.5 * flare, colour, spec.pillar * strength, r * 1.7);
    orb(ctx, x, y - r * 0.5, r * 0.18 * flare, [255, 255, 255], spec.pillar * 0.7 * strength, r * 1.4);
  }
  if (spec.rays) {
    const tint = css(mixRgb(colour, [255, 255, 255], 0.3));
    beams(ctx, x, cy, r * 1.65 * lerp(0.6, 1, s.a), spec.rays, time * 0.24,
      (i) => (mythic ? (i % 2 ? '#FFD454' : rainbow(time, i * 40)) : tint), (rank === 1 ? 0.24 : 0.36) * strength);
  }
  if (s.jackpot) {
    beams(ctx, x, cy, r * 1.65 * lerp(0.5, 1, s.a), 14, -time * 0.5, (i) => (i % 2 ? '#FFFBE8' : '#FFD84A'), 0.34 * s.a);
  }
  // Shock rings at the moment of the break.
  for (let i = 0; i < Math.max(0, rank); i++) {
    const k = clamp((s.t - i * 0.09) / 0.5);
    if (k <= 0 || k >= 1) continue;
    ctx.beginPath();
    ctx.arc(x, cy, r * lerp(0.4, 1.75, easeOutCubic(k)), 0, TAU);
    ctx.strokeStyle = css(mixRgb(colour, [255, 255, 255], 0.55), (1 - k) * 0.6);
    ctx.lineWidth = r * 0.07 * (1 - k) + 1;
    ctx.stroke();
  }
  if (mythic) {
    ctx.save();
    ctx.globalAlpha *= strength * 0.75;
    ctx.lineWidth = Math.max(1.2, r * 0.028);
    for (let i = 0; i < 18; i++) {
      ctx.beginPath();
      ctx.arc(x, cy, r * 1.42, (i / 18) * TAU + time * 0.4, ((i + 0.82) / 18) * TAU + time * 0.4);
      ctx.strokeStyle = i % 2 ? '#FFE38A' : rainbow(time, i * 20);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** Unit box of the erupting cluster sprite. */
const BX = 1.4;
const BT = 1.35;
const BB = 0.6;

function burstSprite(ctx: Ctx, o: GeodeDrawOptions): { key: string; paint: () => HTMLCanvasElement } {
  const px = bucket(o.r * BURST * dprOf(ctx));
  const key = `burst|${o.crystal.id}|${px}`;
  return {
    key,
    paint: () => cutSprites.get(key, BX * 2 * px, (BT + BB) * px, (c) => {
      c.setTransform(px, 0, 0, px, BX * px, BT * px);
      paintBurst(c, o.crystal, o.crystal.rarity, inkWidth(o.r) / BURST);
    }),
  };
}

function splitCore(ctx: Ctx, o: GeodeDrawOptions): void {
  const s = splitState(o);
  const { x, y, r } = o;
  const lit = mixRgb(rgb(o.crystal.color2), [255, 255, 255], 0.45);
  const dim = s.miss ? 0.45 : 1;
  // Light welling up out of the break.
  const column = clamp(1 - s.t / 0.6);
  orb(ctx, x, y, r * 0.6, lit, (0.45 + column * 0.5) * dim, r * 1.35);
  orb(ctx, x, y + r * 0.12, r * 0.85, mixRgb(rgb(o.crystal.color), [255, 255, 255], 0.2), 0.45 * s.a * dim);
  // The cluster thrusts up out of the heart of the stone.
  const k = clamp((s.t - 0.04) / 0.42);
  if (k > 0 && !s.miss) {
    const unit = r * BURST * easeOutBack(k, 2) * (s.jackpot ? 1.07 : 1);
    const img = burstSprite(ctx, o).paint();
    ctx.drawImage(img, x - BX * unit, y + r * 0.34 - 0.34 * unit - BT * unit, BX * 2 * unit, (BT + BB) * unit);
  }
  if (s.jackpot) orb(ctx, x, y, r * 0.95, [255, 246, 200], 0.7 * s.a);
}

const CUT_W = 2.5 * CUT_SX;
const CUT_H = 2.3;

function cutKey(ctx: Ctx, o: GeodeDrawOptions, side: -1 | 1, miss: boolean): { key: string; px: number } {
  const px = bucket(o.r * dprOf(ctx));
  const l = lookOf(o);
  return { px, key: `${o.tier}|${o.seed}|${o.crystal.id}|${o.stars}|${l.rarity}|${l.golden ? 1 : 0}|${px}|${side}|${miss ? 1 : 0}` };
}

function cutSprite(ctx: Ctx, o: GeodeDrawOptions, geo: Geometry, side: -1 | 1, miss: boolean): HTMLCanvasElement {
  const { key, px } = cutKey(ctx, o, side, miss);
  const l = lookOf(o);
  return cutSprites.get(key, CUT_W * px, CUT_H * px, (c) => {
    c.setTransform(px, 0, 0, px, (CUT_W / 2) * px, (CUT_H / 2) * px);
    paintCutFace(c, geo, o.crystal, o.stars, o.seed + side, CUT_SX, CUT_SY, inkWidth(o.r), side, miss, materialOf(l), l.rarity);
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
  const burst = burstSprite(ctx, o);
  if (!cutSprites.has(burst.key)) burst.paint();
  else warmSpecimen(ctx, o.crystal, o.r * HERO);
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
    ctx.moveTo(side * r * 2, -r * 1.7);
    for (const [px, py] of edge) ctx.lineTo(px, py);
    ctx.lineTo(side * r * 2, r * 1.4);
    ctx.closePath();
    ctx.clip();
    blit(ctx, shell, r);
    // Ink the broken edge while the half still shows its outer face.
    ctx.scale(r, r);
    ctx.beginPath();
    tracePath(ctx, geo);
    ctx.clip();
    strokeLine(ctx, geo.split.map(([px, py]) => [px - side * q * 1.6, py] as Pt), INK, inkWidth(r) * 2);
  } else {
    blit(ctx, shell, r);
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
    orb(ctx, 0, r * 0.12, r * CUT_SX * CAVITY * 1.3, rgb(o.crystal.color),
      (s.miss ? 0.07 : s.jackpot ? 0.46 : 0.24) * pulse, r * CAVITY * 1.0);
    ctx.restore();
  }
  ctx.restore();
}

/** Chunks of crystal flung out by the break. */
function chips(ctx: Ctx, o: GeodeDrawOptions, s: SplitState, count: number): void {
  if (s.t > 0.9 || s.miss) return;
  const r = rng(o.seed ^ 0x6c1f);
  for (let i = 0; i < count; i++) {
    const a = -Math.PI * (0.08 + r() * 0.84);
    const speed = (1.5 + r() * 1.7) * o.r;
    const size = o.r * (0.028 + r() * 0.036);
    const x = o.x + Math.cos(a) * speed * s.t;
    const y = o.y + Math.sin(a) * speed * s.t + o.r * 2.6 * s.t * s.t;
    const spin = r() * TAU + s.t * (6 + r() * 8);
    const fade = clamp((0.9 - s.t) / 0.3);
    const gem = o.crystal.rarity === 'MYTHIC' && i % 2 ? PRISM[i % 5]! : [o.crystal.color, o.crystal.color2] as const;
    const pts: Pt[] = [0, 1, 2, 3].map((j) => {
      const b = spin + (j * TAU) / 4;
      const d = size * (j % 2 ? 0.6 : 1.5);
      return [x + Math.cos(b) * d, y + Math.sin(b) * d] as Pt;
    });
    ctx.globalAlpha = fade;
    fillPoly(ctx, pts, gem[0]);
    fillPoly(ctx, [pts[0]!, pts[1]!, pts[2]!], gem[1]);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(0.8, o.r * 0.012);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

/** Little broken stones on the bench. */
function rubble(ctx: Ctx, o: GeodeDrawOptions, s: SplitState): void {
  const mat = materialOf(lookOf(o));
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
    const pts: Pt[] = Array.from({ length: 5 }, (_, j) => {
      const a = spin + (j / 5) * TAU;
      const d = size * (0.7 + r() * 0.5);
      return [x + Math.cos(a) * d, y + Math.sin(a) * d * 0.75] as Pt;
    });
    fillPoly(ctx, pts, mat.base);
    fillPoly(ctx, [pts[2]!, pts[3]!, pts[4]!], mat.light);
    ctx.beginPath();
    ctx.moveTo(pts[0]![0], pts[0]![1]);
    for (const [px, py] of pts) ctx.lineTo(px, py);
    ctx.closePath();
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1, o.r * 0.018);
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
  const l = lookOf(o);
  const geo = geometry(o.tier, o.seed);
  const shell = shellSprite(ctx, l, o.r);
  const { x, y, r, time } = o;
  const rarity = o.crystal.rarity;
  const rank = RANK[rarity];
  const spec = BLAZE[rank]!;
  ctx.save();
  ctx.translate(0, pz.dy);
  if (rarity === 'MYTHIC' && !s.miss) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(r * 1.18, r * 1.18);
    ctx.globalAlpha *= s.a;
    mythicOrbit(ctx, time, false);
    ctx.restore();
  }
  halfOfShell(ctx, o, s, -1, geo, shell);
  halfOfShell(ctx, o, s, 1, geo, shell);

  // The specimen pops up out of the heart of the stone.
  const c = clamp((s.t - 0.1) / 0.46);
  if (c > 0) {
    const scale = easeOutBack(c, 2.3);
    const bob = Math.sin(time * 2.1) * r * 0.016 * clamp(s.t - 0.6);
    const size = r * HERO * (s.miss ? 0.9 : s.jackpot ? 1.07 : 1) * scale;
    const cy = lerp(y + r * 0.45, y + r * 0.14, easeOutCubic(c)) + bob;
    const lit = mixRgb(rgb(o.crystal.color2), [255, 255, 255], 0.35);
    orb(ctx, x, cy - size * 0.05, size * 0.54, lit, (s.miss ? 0.2 : 0.62) * c);
    drawSpecimenSprite(ctx, o.crystal, x, cy, size, r * HERO, s.miss);
  }
  rubble(ctx, o, s);
  chips(ctx, o, s, spec.chips);

  // Sparkle glints.
  const count = s.miss ? 2 : Math.min(SPARKS.length, Math.round(spec.sparks * (s.jackpot || l.golden ? 1.5 : 1)));
  const appear = clamp((s.t - 0.22) / 0.2);
  for (let i = 0; i < count; i++) {
    const [sx, sy] = SPARKS[i]!;
    const wave = Math.sin(time * 3.3 + i * 2.4);
    const a = clamp(wave * 0.9 + 0.35) * appear;
    const tint = rarity === 'MYTHIC' && i % 2 ? rainbow(time, i * 50) : i % 3 === 0 ? '#FFF2B0' : '#FFFFFF';
    glint(ctx, x + sx * r, y + sy * r, r * (i % 3 === 0 ? 0.12 : 0.078) * (0.6 + a * 0.5), tint, a);
  }
  // Glitter that keeps rising from the rarer breaks.
  if (rank >= 2 && !s.miss && !reducedMotion()) {
    const n = rank === 3 ? 12 : 7;
    for (let i = 0; i < n; i++) {
      const phase = (time * (0.24 + (i % 3) * 0.07) + i / n) % 1;
      const px = x + Math.sin(i * 12.9) * r * 1.25 + Math.sin(time * 1.6 + i) * r * 0.06;
      const py = y + r * (0.5 - phase * 1.8);
      const a = Math.sin(phase * Math.PI) * s.a;
      orb(ctx, px, py, r * 0.09, splitTone(o), a * 0.8);
      glint(ctx, px, py, r * 0.045, '#FFFFFF', a);
    }
  }

  // The instant of the break.
  const flash = clamp(1 - s.t / 0.2);
  if (flash > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    orb(ctx, x, y, r * (0.34 + rank * 0.05) * (1 + s.t * 4), [255, 244, 214], flash, r * 1.4);
    glint(ctx, x, y - r * 0.2, r * (0.8 + rank * 0.18) * (0.5 + s.t * 3), '#FFF8E0', flash);
    ctx.restore();
  }
  if (rarity === 'MYTHIC' && !s.miss) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(r * 1.18, r * 1.18);
    ctx.globalAlpha *= s.a;
    mythicOrbit(ctx, time, true);
    ctx.restore();
  }
  ctx.restore();
}

// ---------- Public layers ----------
/** Contact shadow, aura and anything behind the crystal core. */
export function drawGeodeBack(ctx: CanvasRenderingContext2D, o: GeodeDrawOptions): void {
  ctx.save();
  if (o.splitAge !== null) {
    splitBack(ctx, o);
    ctx.restore();
    return;
  }
  const p = pose(o);
  const l = lookOf(o);
  const { x, y, r } = o;
  const floor = y + r * FLOOR;
  const near = clamp(1 - p.air * 0.8);
  aura(ctx, o, l, p.alpha);
  if (o.hitsNeeded > 1) {
    // Mega-Geode: a heavy, breathing orange aura.
    const pulse = 0.5 + 0.5 * Math.sin(o.time * 3.2);
    orb(ctx, x, y - r * 0.05, r * (1.55 + pulse * 0.1), [255, 130, 40], (0.55 + pulse * 0.22) * p.alpha);
  }
  if (o.fever) orb(ctx, x, y, r * 1.35, [255, 196, 50], 0.42);
  if (getTier(o.tier).silhouette === 'meteor' && o.spawnAge > SPAWN_TIME) satellites(ctx, o, false);
  if (l.rarity === 'MYTHIC' && o.spawnAge > SPAWN_TIME * 0.5) {
    ctx.save();
    applyPose(ctx, o, p);
    ctx.scale(r, r);
    mythicOrbit(ctx, o.time, false);
    ctx.restore();
  }
  contactShadow(ctx, x + p.dx, floor, r * lerp(0.5, 1, near), 0.62 * lerp(0.3, 1, near));
  masteryRing(ctx, o, p.alpha);

  // Dust kicked up as it lands.
  const u = o.spawnAge - SPAWN_TIME * 0.5;
  if (u > 0 && u < 0.36 && getTier(o.tier).silhouette !== 'meteor') {
    const k = u / 0.36;
    for (let i = 0; i < 12; i++) {
      const side = i % 2 ? 1 : -1;
      const n = i >> 1;
      const reach = r * (0.62 + n * 0.12 + easeOutCubic(k) * (0.22 + n * 0.035));
      const rise = r * (0.04 + ((n * 7) % 5) * 0.028) * (0.4 + k);
      orb(ctx, x + side * Math.min(reach, r * 1.42), floor - rise,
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

/** Intact shell with its living light and cracks, or the split halves. */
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
  const l = lookOf(o);
  const geo = geometry(o.tier, o.seed);
  const shell = shellSprite(ctx, l, o.r);
  // Painted a few frames after the shell so a spawn never does both at once.
  const light = o.spawnAge > SPAWN_TIME * 0.7 ? glowSprite(ctx, l, o.r) : null;
  ctx.save();
  applyPose(ctx, o, p);
  blit(ctx, shell, o.r);
  if (light) {
    const beat = reducedMotion() ? 0.4 : Math.pow(0.5 + 0.5 * Math.sin(o.time * (l.rarity === 'RARE' ? 2.2 : 3)), 1.6);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= 0.05 + beat * 0.42;
    blit(ctx, light, o.r);
    ctx.restore();
  }
  gleam(ctx, o, l, geo);
  megaBands(ctx, o, geo);
  megaCracks(ctx, o, l, geo);
  if (o.spawnAge > SPAWN_TIME * 0.6) {
    ctx.save();
    ctx.scale(o.r, o.r);
    rarityLive(ctx, dressing(l), o.time, reducedMotion());
    if (l.golden) {
      for (let i = 0; i < 6; i++) {
        const a = clamp(Math.sin(o.time * 2.7 + i * 1.9) * 1.8 - 0.7);
        const at: Pt = [Math.sin(i * 7.3) * 0.9, -0.2 + Math.cos(i * 4.1) * 0.7];
        glint(ctx, at[0], at[1], 0.17 * (0.5 + a * 0.6), '#FFFDF0', a);
      }
    }
    ctx.restore();
  }
  ctx.restore();
  if (geo.kind === 'meteor' && o.spawnAge > SPAWN_TIME) satellites(ctx, o, true);
  tierMotes(ctx, o);
  ctx.restore();
  prewarm(ctx, o, geo);
}

const SLOT_FOR: Record<Rarity, number> = { COMMON: 0, RARE: 2, EPIC: 4, MYTHIC: 5 };

/** Standalone portrait of a tier's geode for menus and reveal cards. Fits within radius r. */
export function drawGeodePreview(
  ctx: CanvasRenderingContext2D, tier: number, x: number, y: number, r: number, stars: number,
  time: number, opts?: { open?: boolean; locked?: boolean; rarity?: Rarity; golden?: boolean },
): void {
  const def = getTier(tier);
  const seed = previewSeed(def.tier);
  const s = clamp(Math.round(stars) || 1, 1, 5);
  const rarity = opts?.rarity ?? 'COMMON';
  const golden = opts?.golden ?? false;
  if (opts?.locked) {
    const rr = r * 0.92;
    ctx.save();
    const pulse = 0.5 + 0.5 * Math.sin(time * 1.6 + tier);
    orb(ctx, x, y, r, [140, 112, 220], 0.34 + pulse * 0.14);
    contactShadow(ctx, x, y + rr * FLOOR, rr * 0.9, 0.5);
    ctx.translate(x, y);
    blit(ctx, shellSprite(ctx, { tier: def.tier, seed, stars: 1, rarity: 'COMMON', golden: false }, rr, true), rr);
    orb(ctx, 0, -rr * 0.05, rr * 0.55, [190, 160, 255], 0.4);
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
  const plain = rarity === 'COMMON' && !golden;
  const rr = open ? r * 0.62 : r * (plain ? 0.88 : 0.78);
  const slot = opts?.rarity ? SLOT_FOR[rarity] : 4;
  const crystal: CrystalDef = CRYSTALS.find((c) => c.tier === def.tier && c.slot === slot) ?? CRYSTALS[0]!;
  const o: GeodeDrawOptions = {
    x, y: y + rr * (open ? 0.13 : plain ? 0.04 : 0.14), r: rr, tier: def.tier, stars: s, seed, crystal, time,
    spawnAge: 30, teaser: null, hitsDone: 0, hitsNeeded: 1, hitAge: null,
    splitAge: open ? 30 : null, grade: open ? 'PERFECT' : null, fever: false, rarity, golden,
  };
  drawGeodeBack(ctx, o);
  drawGeodeCore(ctx, o);
  drawGeodeFront(ctx, o);
}
