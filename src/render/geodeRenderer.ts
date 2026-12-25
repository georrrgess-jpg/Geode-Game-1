/**
 * The hero art: eight places, four rarity dressings and the golden geode, with drop-in,
 * tremble, Mega-Geode and split states. The stones are 3D renders (art/geodes.py); light,
 * cracks and motion run per frame.
 */
import type { BreakStyle, CrystalDef, GeodeDrawOptions, Rarity, RockTrait } from '../shared/types';
import { displayFont, INK } from '../shared/theme';
import { CRYSTALS, getTier } from '../data/catalog';
import { SPAWN_TIME } from '../game/balance';
import {
  TAU, type Ctx, type Pt, type RGB, alpha, bucket, clamp, css, dprOf, easeOutBack, easeOutCubic,
  fillPoly, glint, glow, hsl, lerp, makeCanvas, mixRgb, orb, reducedMotion, rgb, rng, strokeLine,
} from './geodeUtil';
import {
  type Geometry, type Material, FLOOR, GOLD, MATERIALS, buildGeometry, pairs, tracePath, wedge,
} from './geodeShell';
import { PRISM, RANK, TONES } from './geodeRarity';
import {
  BOX_TOP, BOX_W, BOX_X, BURST_ROOT, type HalfLook, beamSprite, blit, burstSprite, chunkSprite, halfSprite, hasHalf,
  lockedSprite, shardSprite, SHARDS, shellName, warmthOf,
} from './geodeSprites';
import { META } from './geodeMeta';
import { preloadSprites, sprite } from './sprites';
import { drawSpecimenSprite } from './crystalArt';
import { drawTrimmed, scaledCopy } from './blit';
import { glintSprite, litShell } from './stageLight';
import { breakClock } from './fxBreak';
import { heartbeat, traitAura, traitFront, traitSkin, traitSplit, warmTrait } from './geodeTraits';

const geometries = new Map<string, Geometry>();

// Split pose. Widest point stays about 1.6 r, including the spring overshoot.
const HALF_SPREAD = 0.9;
const HALF_TILT = 0.09;
/** Resting size of the specimen between the halves, in radii. */
const HERO = 1.24;

interface Look {
  tier: number;
  seed: number;
  stars: number;
  rarity: Rarity;
  golden: boolean;
  /** Plain rocks lean a little cooler or warmer: -1, 0 or 1. */
  warmth: -1 | 0 | 1;
}

const lookOf = (o: GeodeDrawOptions): Look => ({
  tier: o.tier, seed: o.seed, stars: o.stars, rarity: o.rarity ?? o.teaser ?? 'COMMON', golden: o.golden ?? false,
  warmth: !o.look || Math.abs(o.look.hue) < 2 ? 0 : o.look.hue < 0 ? -1 : 1,
});

function geometry(tier: number, seed: number): Geometry {
  const key = `${tier}|${seed}`;
  let v = geometries.get(key);
  if (!v) {
    v = buildGeometry(getTier(tier).silhouette, getTier(tier).tier, seed);
    geometries.set(key, v);
    if (geometries.size > 32) geometries.delete(geometries.keys().next().value as string);
  }
  return v;
}

const materialOf = (l: Look): Material => (l.golden ? GOLD : MATERIALS[getTier(l.tier).silhouette]);

const previewSeed = (tier: number): number => tier * 7919 + 17;

// ---------- The rendered shell ----------
/** The stone itself, around the current origin. A plain shaded stand-in until it has loaded. */
function paintShell(ctx: Ctx, l: Look, r: number, on: GeodeDrawOptions | null = null): void {
  const img = sprite(shellName(l.tier, l.rarity, l.golden));
  if (img) {
    // resampled once to the size it is drawn at: at rest it is then copied pixel for pixel
    const side = BOX_W * r * dprOf(ctx);
    const sized = side <= img.naturalWidth * 1.25 ? scaledCopy(img, side, side) : img;
    const still = l.warmth && l.rarity === 'COMMON' && !l.golden ? warmthOf(sized, l.warmth) : sized;
    // on the stage the stone takes the light of the lamp and of its place
    const lit = on?.look
      ? litShell(still, l.tier, on.look.mirror, on.splitAge === null && on.spawnAge > SPAWN_TIME + 0.3 && (on.hitAge ?? 9) > 0.5, on.time)
      : null;
    if (!lit || lit.mix < 1) drawTrimmed(ctx, still, -BOX_X * r, -BOX_TOP * r, BOX_W * r, BOX_W * r, img);
    if (lit) {
      const before = ctx.globalAlpha;
      ctx.globalAlpha = before * lit.mix;
      drawTrimmed(ctx, lit.img, -BOX_X * r, -BOX_TOP * r, BOX_W * r, BOX_W * r, img);
      ctx.globalAlpha = before;
    }
    return;
  }
  const mat = materialOf(l);
  ctx.save();
  ctx.scale(r, r);
  const g = ctx.createRadialGradient(-0.35, -0.4, 0.05, 0, 0, 1.15);
  g.addColorStop(0, mat.hi);
  g.addColorStop(0.35, mat.light);
  g.addColorStop(0.7, mat.base);
  g.addColorStop(1, mat.deep);
  ctx.beginPath();
  tracePath(ctx, geometry(l.tier, l.seed));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
}

/** A Mega-Geode is the one held by straps; an armoured rock also takes two hits but is not one. */
const isMega = (o: GeodeDrawOptions): boolean => o.hitsNeeded > 1 && o.trait !== 'armored';

/** The colour of the light inside a geode. */
const innerTone = (l: Look): RGB =>
  l.golden ? GOLD_GLOW : l.rarity === 'COMMON' ? rgb(materialOf(l).energy) : TONES[l.rarity].glow;

/** The pocket of crystals breathes with light, and glints drift about inside it. */
function windowLight(ctx: Ctx, o: GeodeDrawOptions, l: Look, win: readonly number[]): void {
  const [x, y, rx, ry] = win as [number, number, number, number];
  const calm = reducedMotion();
  const t = o.time + (o.seed % 13);
  const beat = calm ? 0.5 : Math.pow(0.5 + 0.5 * Math.sin(t * 1.9), 1.4);
  const tone = innerTone(l);
  const boost = l.rarity === 'COMMON' && !l.golden ? 1 : 1.3;
  orb(ctx, x, y, rx * 1.75, tone, (0.12 + beat * 0.34) * boost, ry * 1.75);
  orb(ctx, x, y, rx * 0.75, mixRgb(tone, [255, 255, 255], 0.6), 0.08 + beat * 0.4, ry * 0.75);
  for (let i = 0; i < 3; i++) {
    const a = calm ? (i ? 0 : 0.7) : clamp(Math.sin(t * 2.6 + i * 2.2) * 1.7 - 0.6);
    glint(ctx, x + Math.sin(t * 0.5 + i * 2.4) * rx * 0.62, y + Math.cos(t * 0.7 + i * 1.7) * ry * 0.55,
      0.085 * (0.5 + a * 0.5), '#FFFFFF', a);
  }
}

/** Glints catch the facet ridges one after another, and now and then one runs over the crown. */
function travellingGlints(ctx: Ctx, o: GeodeDrawOptions, l: Look, spots: readonly number[]): void {
  if (reducedMotion()) return;
  const tint = l.golden ? '#FFF6C8' : '#FFFFFF';
  const n = spots.length >> 1;
  for (let j = 0; j < 3 && n; j++) {
    const clock = o.time * 0.85 + j * 0.37;
    const i = (Math.floor(clock) * 5 + j * 4 + (o.seed % 11)) % n;
    const a = Math.pow(Math.sin((clock % 1) * Math.PI), 3);
    const x = spots[i * 2]!;
    const y = spots[i * 2 + 1]!;
    orb(ctx, x, y, 0.13, [255, 250, 235], a * 0.55);
    glint(ctx, x, y, 0.16 * (0.45 + a * 0.55), tint, a);
  }
}

/** The upper edge of each outline, left to right: sorted once, walked every frame. */
const rims = new WeakMap<Geometry, Pt[]>();

/** A star of light sliding along the upper rim. */
function rimRunner(ctx: Ctx, o: GeodeDrawOptions, l: Look, geo: Geometry): void {
  if (reducedMotion() || isMega(o)) return;
  const k = ((o.time + (o.seed % 53) / 11) % 4.4) / 1.3;
  if (k >= 1) return;
  let rim = rims.get(geo);
  if (!rim) rims.set(geo, rim = geo.outline.filter((p) => p[1] < 0.05).sort((a, b) => a[0] - b[0]));
  if (rim.length < 2) return;
  const at = (u: number): Pt => {
    const f = clamp(u) * (rim.length - 1);
    const a = rim[Math.floor(f)]!;
    const b = rim[Math.min(rim.length - 1, Math.floor(f) + 1)]!;
    return [lerp(a[0], b[0], f % 1) * 0.95, lerp(a[1], b[1], f % 1) * 0.95];
  };
  const fade = Math.sin(k * Math.PI);
  const colour = l.golden ? '#FFE48A' : l.rarity === 'COMMON' ? '#FFFFFF' : TONES[l.rarity].pale;
  strokeLine(ctx, [at(k - 0.2), at(k - 0.13), at(k - 0.06), at(k)], alpha(colour, fade * 0.7), 0.028);
  const [x, y] = at(k);
  orb(ctx, x, y, 0.2, innerTone(l), fade * 0.8);
  glint(ctx, x, y, 0.19 * fade, '#FFFFFF', fade);
}

const MOTES: Record<Rarity, number> = { COMMON: 0, RARE: 7, EPIC: 11, MYTHIC: 16 };

/** Motes of light drifting up around the rarer stones. */
function rarityMotes(ctx: Ctx, o: GeodeDrawOptions, l: Look): void {
  const count = Math.max(MOTES[l.rarity], l.golden ? 12 : 0);
  if (!count || o.spawnAge < SPAWN_TIME) return;
  const calm = reducedMotion();
  const tone = innerTone(l);
  const fadeIn = clamp((o.spawnAge - SPAWN_TIME) / 0.5);
  const r = rng(o.seed ^ 0x40735);
  for (let i = 0; i < count; i++) {
    const speed = 0.11 + r() * 0.12;
    const start = r();
    const phase = calm ? start : (o.time * speed + start) % 1;
    const side = i % 2 ? 1 : -1;
    const x = o.x + side * o.r * (0.5 + r() * 0.82) + Math.sin(o.time * (calm ? 0 : 1.1) + i * 2.1) * o.r * 0.09;
    const y = o.y + o.r * (0.78 - phase * 1.95);
    const a = Math.sin(phase * Math.PI) * fadeIn;
    const colour = l.rarity === 'MYTHIC' && i % 2 ? rgb(PRISM[i % 5]![0]) : tone;
    const size = o.r * (0.02 + r() * 0.03);
    orb(ctx, x, y, size * 3.6, colour, a * 0.85);
    glint(ctx, x, y, size * (i % 3 ? 1.1 : 2.2), '#FFFFFF', a);
  }
}

/** Glowing seams breathe and carry sparks; crystal tips twinkle. */
function shellLife(ctx: Ctx, o: GeodeDrawOptions, l: Look): void {
  const fx = META.fx[`${l.tier}-${l.golden ? 'golden' : l.rarity.toLowerCase()}`];
  if (!fx) return;
  const calm = reducedMotion();
  const t = o.time;
  ctx.save();
  ctx.scale(o.r, o.r);
  ctx.globalCompositeOperation = 'lighter';
  const kind = getTier(l.tier).silhouette;
  if (l.rarity === 'COMMON' && !l.golden && (kind === 'obsidian' || kind === 'meteor' || kind === 'frost')) {
    const beat = calm ? 0.5 : 0.5 + 0.5 * Math.sin(t * 2);
    orb(ctx, 0, 0.05, 0.8, rgb(MATERIALS[kind].energy), 0.06 + beat * 0.12);
  }
  if (!l.golden && l.rarity !== 'COMMON') {
    const tone = TONES[l.rarity];
    const beat = calm ? 0.4 : Math.pow(0.5 + 0.5 * Math.sin(t * (l.rarity === 'RARE' ? 2.2 : 3)), 1.6);
    const veins = fx.veins.map(pairs);
    for (const v of veins) {
      strokeLine(ctx, v, css(tone.glow, 0.05 + beat * 0.2), 0.085);
      strokeLine(ctx, v, css(tone.glow, 0.08 + beat * 0.32), 0.032);
    }
    if (!calm) {
      for (let i = 0; i < veins.length; i += 2) {
        const v = veins[i]!;
        const k = ((t * 0.55 + i * 0.29) % 1.5) * (v.length - 1);
        const a = v[Math.floor(k)];
        const b = v[Math.floor(k) + 1];
        if (!a || !b) continue;
        const x = lerp(a[0], b[0], k % 1);
        const y = lerp(a[1], b[1], k % 1);
        orb(ctx, x, y, 0.15, tone.glow, 0.85);
        glint(ctx, x, y, 0.07, '#FFFFFF', 0.9);
      }
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  pairs(fx.tips).forEach(([x, y], i) => {
    const a = calm ? 0 : clamp(Math.sin(t * 2.3 + i * 2.1) * 2.2 - 1.2);
    glint(ctx, x, y, 0.15 * (0.4 + a * 0.6), '#FFFFFF', a);
  });
  ctx.globalCompositeOperation = 'lighter';
  // armour covers the pocket and the ridges until it is knocked off
  if (o.trait !== 'armored' || o.hitsDone > 0) {
    if (fx.win?.length === 4) windowLight(ctx, o, l, fx.win);
    ctx.globalCompositeOperation = 'source-over';
    if (fx.spots) travellingGlints(ctx, o, l, fx.spots);
  }
  ctx.restore();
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
    // about 2 px down into the cushion and back up
    if (!calm) p.dy += Math.exp(-u * 9) * Math.sin(u * 20) * 0.036 * o.r;
  } else if (!calm && (l.golden || l.rarity === 'EPIC' || l.rarity === 'MYTHIC')) {
    // Something inside wants out: a short shudder now and then.
    const burst = Math.pow(Math.max(0, Math.sin(o.time * 2.6)), 6);
    // below this the shake is a fraction of a pixel, and a still rock is far cheaper to draw
    if (burst > 0.05) {
      p.dx += Math.sin(o.time * 47) * 0.018 * o.r * burst;
      p.rot += Math.sin(o.time * 39) * 0.012 * burst;
    }
  }

  if (o.trait === 'volatile' && !calm && t >= SPAWN_TIME + 0.3) {
    const b = heartbeat(o.time);
    p.dx += Math.sin(o.time * 71) * 0.022 * o.r * b;
    p.sx *= 1 + 0.035 * b;
    p.sy *= 1 + 0.035 * b;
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
  const turn = p.rot + (o.look?.tilt ?? 0);
  if (turn) ctx.rotate(turn);
  if (o.look) {
    const k = sizeOf(o);
    ctx.scale(o.look.mirror ? -k : k, k);
  }
  ctx.globalAlpha *= p.alpha;
}

/** A Mega keeps its own size; any other rock is a little larger or smaller than its kind. */
const sizeOf = (o: GeodeDrawOptions): number => (o.look && !isMega(o) ? o.look.scale : 1);

/** The same size and side for what stands upright on the resting line: the opened pieces and their trimmings. */
function applyLook(ctx: Ctx, o: GeodeDrawOptions): void {
  if (!o.look) return;
  const k = sizeOf(o);
  ctx.translate(o.x, o.y + FLOOR * o.r);
  ctx.scale(o.look.mirror && o.trait !== 'twin' ? -k : k, k);
  ctx.translate(-o.x, -o.y - FLOOR * o.r);
}

function contactShadow(ctx: Ctx, x: number, y: number, w: number, a: number): void {
  orb(ctx, x, y, w * 1.2, [26, 10, 30], a * 0.62, w * 0.23);
  orb(ctx, x, y, w * 0.8, [20, 6, 24], a * 0.8, w * 0.12);
}

const rainbow = (time: number, offset = 0): string => hsl(time * 90 + offset, 95, 66);

const GOLD_GLOW: RGB = [255, 196, 40];

/** Soft beams of light turning behind the stone. */
function beams(ctx: Ctx, x: number, y: number, radius: number, count: number, spin: number, colors: readonly string[], a: number): void {
  if (a <= 0.01) return;
  const img = beamSprite(count, colors);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin);
  ctx.globalAlpha *= clamp(a);
  ctx.drawImage(img, -radius, -radius, radius * 2, radius * 2);
  ctx.restore();
}

/** The light a dressed geode gives off behind itself. */
function aura(ctx: Ctx, o: GeodeDrawOptions, l: Look, a: number): void {
  const { x, r, time } = o;
  const y = o.y - r * 0.05;
  const calm = reducedMotion();
  const pulse = calm ? 0.6 : 0.5 + 0.5 * Math.sin(time * 2.4);
  if (l.golden) {
    orb(ctx, x, y, r * (1.6 + pulse * 0.08), GOLD_GLOW, (0.62 + pulse * 0.16) * a);
    beams(ctx, x, y, r * 1.7, 10, time * 0.22, ['#FFC52E', '#FFF3B0'], 0.5 * a);
  }
  if (l.rarity === 'RARE') {
    orb(ctx, x, y, r * (1.42 + pulse * 0.06), TONES.RARE.glow, (0.5 + pulse * 0.18) * a);
  } else if (l.rarity === 'EPIC') {
    orb(ctx, x, y, r * (1.62 + pulse * 0.1), TONES.EPIC.glow, (0.6 + pulse * 0.2) * a);
    orb(ctx, x, y + r * 0.75, r * 1.25, TONES.EPIC.glow, 0.5 * a, r * 0.32);
  } else if (l.rarity === 'MYTHIC') {
    beams(ctx, x, y, r * 1.55, 12, time * 0.26, ['#FFC52E', '#FFC52E', '#FFFBE0'], (0.65 + pulse * 0.15) * a);
    beams(ctx, x, y, r * 1.25, 5, -time * 0.4, PRISM.map((p) => p[0]), 0.45 * a);
    orb(ctx, x, y, r * (1.48 + pulse * 0.1), TONES.MYTHIC.glow, (0.72 + pulse * 0.18) * a);
    orb(ctx, x, y + r * 0.78, r * 1.3, [255, 220, 110], 0.6 * a, r * 0.34);
  }
}

/** How often a second the great auras are repainted: their fans turn a few degrees a second. */
const AURA_HZ = 12;
/** The aura is all soft light: painted at half size and stretched, it looks the same for a quarter of the pixels. */
const AURA_SCALE = 0.5;
const AURA_REACH = 1.8;
let auraCanvas: HTMLCanvasElement | null = null;
let auraKey = '';

/**
 * The aura of a golden, Epic or Mythic stone is several wide, turning layers of light. At rest they
 * are painted together onto one canvas a few times a second, and that is copied each frame.
 */
function cachedAura(ctx: Ctx, o: GeodeDrawOptions, l: Look, a: number): void {
  const great = l.golden || l.rarity === 'EPIC' || l.rarity === 'MYTHIC';
  // a still portrait (no frames to save) and the drop-in's fade are painted directly
  if (!great || a < 0.999 || o.seed === previewSeed(o.tier)) return aura(ctx, o, l, a);
  const k = dprOf(ctx) * AURA_SCALE;
  const half = Math.ceil(o.r * AURA_REACH * k);
  const key = `${Math.floor(o.time * AURA_HZ)}|${l.rarity}|${l.golden ? 1 : 0}|${o.r}|${k}`;
  if (!auraCanvas) auraCanvas = makeCanvas(half * 2, half * 2);
  const c = auraCanvas.getContext('2d');
  if (!c) return aura(ctx, o, l, a);
  if (key !== auraKey) {
    auraKey = key;
    if (auraCanvas.width !== half * 2) auraCanvas.width = auraCanvas.height = half * 2;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, half * 2, half * 2);
    c.setTransform(k, 0, 0, k, half - o.x * k, half - o.y * k);
    aura(c, o, l, 1);
  }
  const size = (half * 2) / k;
  ctx.drawImage(auraCanvas, o.x - size / 2, o.y - size / 2, size, size);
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
  const img = sprite('geode/8-common');
  if (!img) return;
  for (let i = 0; i < 3; i++) {
    const a = o.time * 0.75 + (i * TAU) / 3 + (o.seed % 7);
    const s = Math.sin(a);
    if (s >= 0 !== front) continue;
    const x = o.x + Math.cos(a) * o.r * 1.24;
    const y = o.y - o.r * 0.06 + s * o.r * 0.28 - Math.cos(a) * o.r * 0.24;
    const size = o.r * (0.34 - i * 0.06) * (1 + s * 0.2);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a * 1.3);
    ctx.drawImage(img, -size / 2, -size * (BOX_TOP / BOX_W), size, size);
    ctx.restore();
  }
}

/** Embers, frost motes and star dust that drift off the hotter and higher places. */
function tierMotes(ctx: Ctx, o: GeodeDrawOptions): void {
  if (o.tier < 4 || reducedMotion() || o.golden) return;
  const colour = rgb(MATERIALS[getTier(o.tier).silhouette].energy);
  const r = rng(o.seed ^ 0x30735);
  const count = o.tier === 6 || o.tier >= 8 ? 6 : 4;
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
  if (!isMega(o)) return;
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
      // A rounded iron band: drop shadow, dark edges, rolled highlight.
      path(0.06, 'rgba(14,4,30,0.4)', 0.165);
      path(0.006, '#120F20', 0.155);
      path(0, '#343A55', 0.125);
      path(-0.01, '#565F82', 0.082);
      path(-0.026, '#98A3C6', 0.032);
      path(-0.031, '#F2F6FF', 0.01);
      path(0.04, 'rgba(255,170,70,0.6)', 0.012);
      for (let k = 1; k < 8; k++) {
        const t = k / 8;
        const u = 1 - t;
        const x = u * u * x0 + 2 * u * t * mx + t * t * x1;
        const y = u * u * y0 + 2 * u * t * my + t * t * y1;
        for (const [dx, dy, rad, col] of [[0.008, 0.014, 0.048, 'rgba(14,4,30,0.6)'], [0, 0, 0.042, '#B8720A'],
          [-0.006, -0.007, 0.032, '#FFC52E'], [-0.012, -0.014, 0.014, '#FFF8D0']] as const) {
          ctx.beginPath();
          ctx.arc(x + dx, y + dy, rad, 0, TAU);
          ctx.fillStyle = col;
          ctx.fill();
        }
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
  withShellClip(ctx, geo, o.r, () => {
    ctx.rotate(0.55);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= l.golden ? 0.9 : 0.58;
    ctx.drawImage(glintSprite(l.golden || o.stars >= 4), x - 0.4, -1.6, 0.8, 3.2);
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
  style: BreakStyle;
}

/** A twin rock parts down the middle, so each half can carry its own crystal. */
const styleOf = (o: GeodeDrawOptions): BreakStyle =>
  !o.look || o.trait === 'twin' || o.grade === 'MISS' ? 'halves' : o.look.breakStyle;

function splitState(o: GeodeDrawOptions): SplitState {
  const t = o.splitAge ?? 0;
  const style = styleOf(o);
  if (style === 'peel') {
    // the shell folds open like a flower, in no hurry
    const k = clamp(t / 0.8);
    const open = k * k * (3 - 2 * k);
    return {
      t, p: open, q: easeOutCubic(clamp(t / 0.5)), a: easeOutCubic(clamp((t - 0.06) / 0.4)), miss: false,
      jackpot: o.grade === 'JACKPOT', style,
    };
  }
  return {
    t,
    // they burst apart fast, overshoot and rock back
    p: easeOutBack(clamp(t / 0.46), 1.5),
    q: easeOutCubic(clamp((t - 0.03) / 0.36)),
    a: easeOutCubic(clamp((t - 0.06) / 0.4)),
    miss: o.grade === 'MISS',
    jackpot: o.grade === 'JACKPOT',
    style,
  };
}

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
  // an Epic glows in its crystal's own colour while it is in play; purple stays on its badge
  if (rarity === 'EPIC' && o.look) return mixRgb(rgb(o.crystal.color), [255, 255, 255], 0.2);
  return rarity === 'COMMON' ? mixRgb(rgb(o.crystal.color), [255, 236, 196], 0.55) : TONES[rarity].glow;
}

function splitBack(ctx: Ctx, o: GeodeDrawOptions): void {
  const s = splitState(o);
  const { x, y, r, time } = o;
  const floor = y + r * FLOOR;
  const air = getTier(o.tier).silhouette === 'meteor' ? 0.6 : 1;
  for (const side of s.style === 'spin' || s.style === 'lid' ? [] : [-1, 1]) contactShadow(ctx, x + side * r * HALF_SPREAD * s.p, floor, r * lerp(0.95, 0.62, s.q), 0.52 * air);
  contactShadow(ctx, x, floor, r * (s.style === 'lid' ? 0.95 : s.style === 'shatter' ? 1.2 : 0.55) * s.a, 0.5 * air);
  masteryRing(ctx, o, s.a);

  const rank = o.golden ? Math.max(2, RANK[o.crystal.rarity]) : RANK[o.crystal.rarity];
  const spec = BLAZE[rank]!;
  const mythic = o.crystal.rarity === 'MYTHIC';
  const strength = s.a * (s.miss ? 0.45 : 1);
  const cy = y - r * 0.08;
  const colour = splitTone(o);
  // (in play the room behind is already this colour, so the halo stays small: large blends are the cost)
  orb(ctx, x, cy, r * (s.t > 20 ? spec.size : rank ? 0.95 : 1.15) * (s.jackpot ? 1.1 : 1), colour, (spec.glow + (s.jackpot ? 0.12 : 0)) * strength);
  if (s.miss) return;
  if (spec.pillar) {
    const flare = 1 + clamp(1 - s.t / 0.5) * 0.7;
    if (s.t > 20) orb(ctx, x, y - r * 0.5, r * 0.5 * flare, colour, spec.pillar * strength, r * 1.7);
    orb(ctx, x, y - r * 0.5, r * 0.18 * flare, [255, 255, 255], spec.pillar * 0.7 * strength, r * 1.4);
  }
  // (a still portrait keeps its fan of rays; in play the whole room carries them: see fxRarity)
  if (spec.rays && s.t > 20) {
    const hex = `#${mixRgb(colour, [255, 255, 255], 0.3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
    beams(ctx, x, cy, r * 1.9 * lerp(0.6, 1, s.a), spec.rays, time * 0.24,
      mythic ? ['#FFD454', PRISM[0]![0], '#FFD454', PRISM[1]![0], '#FFD454', PRISM[3]![0]] : [hex], (rank === 1 ? 0.5 : 0.75) * strength);
  }
  if (s.jackpot) {
    beams(ctx, x, cy, r * 1.9 * lerp(0.5, 1, s.a), 14, -time * 0.5, ['#FFD84A', '#FFFBE8'], 0.7 * s.a);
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

/** Radii per unit of the rendered cluster: rarer finds throw up a bigger fan. */
const burstUnit = (o: GeodeDrawOptions): number => o.r * (0.86 + RANK[o.crystal.rarity] * 0.07);
const burstPx = (ctx: Ctx, o: GeodeDrawOptions): number => bucket(o.r * dprOf(ctx));

function splitCore(ctx: Ctx, o: GeodeDrawOptions): void {
  const s = splitState(o);
  const { x, y, r } = o;
  const lit = mixRgb(rgb(o.crystal.color2), [255, 255, 255], 0.45);
  const dim = s.miss ? 0.45 : 1;
  // Light welling up out of the break.
  const column = clamp(1 - s.t / 0.6);
  orb(ctx, x, y, r * 0.45, lit, (0.45 + column * 0.5) * dim, r * 1.05);
  orb(ctx, x, y + r * 0.12, r * 0.62, mixRgb(rgb(o.crystal.color), [255, 255, 255], 0.2), 0.45 * s.a * dim);
  if (s.style === 'lid') {
    ctx.save();
    applyLook(ctx, o);
    ctx.translate(x, y);
    ctx.scale(r, r);
    mouth(ctx, o, 0, CUT, MOUTH_RX, MOUTH_RY);
    ctx.restore();
  }
  // The cluster thrusts up out of the heart of the stone.
  const k = clamp((s.t - 0.04) / 0.42);
  if (k > 0 && !s.miss) {
    const unit = burstUnit(o) * easeOutBack(k, 2) * (s.jackpot ? 1.07 : 1);
    const img = burstSprite(o.crystal, burstPx(ctx, o));
    if (img) {
      drawTrimmed(ctx, img, x - BOX_X * unit, y + r * 0.34 - (BOX_TOP + BURST_ROOT) * unit, BOX_W * unit, BOX_W * unit,
        sprite('geode/burst') ?? img);
    }
  }
  if (s.jackpot) orb(ctx, x, y, r * 0.95, [255, 246, 200], 0.7 * s.a);
}

/** `blit` for an opened half, leaving out the empty part of its square. */
function blitHalf(ctx: Ctx, face: HTMLCanvasElement, tier: number, r: number): void {
  drawTrimmed(ctx, face, -BOX_X * r, -BOX_TOP * r, BOX_W * r, BOX_W * r, sprite(`geode/${tier}-half`) ?? face);
}

/** A twin rock opens in two colours: one half cyan, the other magenta. */
function halfCrystal(o: GeodeDrawOptions, side: -1 | 1): CrystalDef {
  if (o.trait !== 'twin') return o.crystal;
  return side < 0
    ? { ...o.crystal, id: 'twin-l', color: '#12B8F4', color2: '#B4F2FF' }
    : { ...o.crystal, id: 'twin-r', color: '#F0249A', color2: '#FFC4E8' };
}

const halfLook = (o: GeodeDrawOptions, miss: boolean, side: -1 | 1 = -1): HalfLook => {
  const l = lookOf(o);
  return { tier: o.tier, rarity: l.rarity, golden: l.golden, stars: o.stars, crystal: halfCrystal(o, side), miss };
};

/** Pale crystals are already bright: give them less added light so the points stay visible. */
const glowRoom = (hex: string): number => {
  const [cr, cg, cb] = rgb(hex);
  return 1 - 0.8 * clamp((cr * 0.3 + cg * 0.55 + cb * 0.15) / 255);
};

// ---------- Five ways to open ----------
/** Where the lid comes off, and the opening it leaves (radii). */
const CUT = -0.04;
const MOUTH_RX = 0.86;
const MOUTH_RY = 0.25;

/** The hollow seen from above: a rim of agate round a bed of crystal, in radii. */
function mouth(ctx: Ctx, o: GeodeDrawOptions, x: number, y: number, rx: number, ry: number): void {
  const l = lookOf(o);
  const rim = l.golden ? '#FFD45C' : l.rarity !== 'COMMON' ? TONES[l.rarity].body : '#F6DDB0';
  const bands: ReadonlyArray<readonly [number, string]> = [
    [1, '#3A2230'], [0.96, rim], [0.86, '#A9682F'], [0.8, '#FBE9C6'], [0.72, o.crystal.color], [0.5, o.crystal.color2],
  ];
  for (const [k, fill] of bands) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx * k, ry * k, 0, 0, TAU);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  // points of crystal on the bed, so it never reads as a flat plate
  const roll = rng(o.seed ^ 0x2f1d);
  for (let i = 0; i < 22; i++) {
    const a = roll() * TAU;
    const d = Math.sqrt(roll()) * 0.62;
    const px = x + Math.cos(a) * rx * d;
    const py = y + Math.sin(a) * ry * d;
    const s = 0.035 + roll() * 0.05;
    const flat = clamp((ry / rx) * 1.4, 0.35, 1);
    ctx.beginPath();
    ctx.moveTo(px - s, py);
    ctx.lineTo(px, py - s * 1.7 * flat);
    ctx.lineTo(px + s, py);
    ctx.lineTo(px, py + s * 0.8 * flat);
    ctx.closePath();
    ctx.fillStyle = i % 3 === 0 ? '#FFFFFF' : i % 3 === 1 ? o.crystal.color2 : o.crystal.color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,20,40,0.35)';
    ctx.lineWidth = 0.012;
    ctx.stroke();
  }
}

/** A line of broken stone across the shell, the same for both parts. */
function tornEdge(ctx: Ctx, o: GeodeDrawOptions, front: boolean): void {
  const n = 12;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const x = -MOUTH_RX + 2 * MOUTH_RX * u;
    const jag = (((o.seed >> (i % 16)) & 3) / 3 - 0.5) * 0.07;
    // the front lip of the bowl dips towards us; the lid's edge runs straight
    const dip = front ? MOUTH_RY * Math.sqrt(Math.max(0, 1 - (x / MOUTH_RX) ** 2)) : 0;
    ctx.lineTo(x, CUT + dip * 0.92 + jag);
  }
}

/** The lower half stays on the bench as a bowl, and the crown flies off to one side and lands on its back. */
function lidOff(ctx: Ctx, o: GeodeDrawOptions, s: SplitState): void {
  const { x, y, r } = o;
  const side = o.seed & 1 ? 1 : -1;
  const calm = reducedMotion();
  const k = clamp(s.t / 0.62);
  const settle = s.t > 0.62 ? Math.exp(-(s.t - 0.62) * 9) * Math.sin((s.t - 0.62) * 26) * 0.12 : 0;
  const turn = side * (2.55 * easeOutCubic(k) + settle) * (calm ? 0.9 : 1);
  const shell = (): void => {
    ctx.save();
    ctx.scale(1 / r, 1 / r);
    paintShell(ctx, lookOf(o), r, o);
    ctx.restore();
  };
  // the crown, behind the bowl
  ctx.save();
  ctx.translate(x + side * r * 1.16 * easeOutCubic(k), y + r * (0.44 * k * k - Math.sin(k * Math.PI) * 1.05));
  const small = lerp(1, 0.74, k);
  ctx.scale(r * small, r * small);
  ctx.rotate(turn);
  ctx.translate(0, 0.42 * k); // it tumbles about its own middle
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-2, -2);
  ctx.lineTo(-2, CUT);
  tornEdge(ctx, o, false);
  ctx.lineTo(2, CUT);
  ctx.lineTo(2, -2);
  ctx.closePath();
  ctx.clip();
  shell();
  ctx.restore();
  // its hollow turns to us as it goes over
  const seen = clamp((Math.abs(turn) - 0.5) / 1.4);
  if (seen > 0) mouth(ctx, o, 0, CUT, MOUTH_RX * 0.97, MOUTH_RY * 1.5 * seen);
  ctx.restore();
  // the bowl, rocking once
  ctx.save();
  ctx.translate(x, y + r * FLOOR);
  ctx.rotate(calm ? 0 : -side * Math.sin(s.t * 13) * Math.exp(-s.t * 6) * 0.13);
  ctx.translate(0, -r * FLOOR);
  ctx.scale(r, r);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-2, 2);
  ctx.lineTo(-2, CUT);
  tornEdge(ctx, o, true);
  ctx.lineTo(2, CUT);
  ctx.lineTo(2, 2);
  ctx.closePath();
  ctx.clip();
  shell();
  ctx.restore();
  ctx.lineJoin = 'round';
  ctx.beginPath();
  tornEdge(ctx, o, true);
  ctx.strokeStyle = '#5B3524';
  ctx.lineWidth = 0.1;
  ctx.stroke();
  ctx.strokeStyle = '#FFEBC4';
  ctx.lineWidth = 0.055;
  ctx.stroke();
  ctx.restore();
}

const SLABS = 15;

/** Nothing stays whole: slabs of the shell burst outwards and come down in a ring of rubble. */
function shattered(ctx: Ctx, o: GeodeDrawOptions, s: SplitState): void {
  const { x, y, r } = o;
  const l = lookOf(o);
  const roll = rng(o.seed ^ 0x51ab);
  const floor = y + r * FLOOR;
  const calm = reducedMotion();
  // two shallow bowls of agate among the rubble keep it a geode
  for (const side of [-1, 1] as const) {
    const face = halfSprite(halfLook(o, false, side), bucket(r * dprOf(ctx)));
    const k = clamp(s.t / 0.5);
    if (!face || k <= 0) continue;
    ctx.save();
    ctx.translate(x + side * r * (0.3 + 0.82 * easeOutCubic(k)), y + r * (0.4 * k * k + 0.02 - Math.sin(k * Math.PI) * 0.75));
    ctx.rotate(side * (1.15 * easeOutCubic(k) + (1 - k) * 2.4));
    ctx.scale(-side * 0.56, 0.56);
    blitHalf(ctx, face, o.tier, r);
    ctx.restore();
  }
  for (let i = 0; i < SLABS; i++) {
    const lane = (i + 0.5) / SLABS;
    const side = i % 2 ? 1 : -1;
    const tx = side * (0.34 + 0.98 * lane + (roll() - 0.5) * 0.16);
    const size = r * (0.19 + roll() * 0.17) * (1.15 - 0.35 * lane);
    const high = 0.9 + roll() * 0.75;
    const k = clamp(s.t / (0.42 + roll() * 0.22));
    const spin = (roll() - 0.5) * 1.2 + (1 - k) * (5 + roll() * 6) * side;
    const lift = roll();
    const img = shardSprite(o.tier, l.rarity, l.golden, i % SHARDS);
    if (!img) continue;
    ctx.save();
    ctx.translate(
      x + r * tx * easeOutCubic(k),
      lerp(y, floor - size * (0.45 + (i < 6 ? 0.5 * lift : 0)), k * k) - (calm ? 0 : Math.sin(k * Math.PI) * r * high),
    );
    ctx.rotate(spin);
    ctx.drawImage(img, -size, -size, size * 2, size * 2);
    ctx.restore();
  }
}

interface Place {
  x: number;
  y: number;
  rot: number;
  k: number;
}
const spot: Place = { x: 0, y: 0, rot: 0, k: 1 };

/** Where one half is (radii from the centre) in the styles that keep two halves. */
function placeOf(o: GeodeDrawOptions, s: SplitState, side: -1 | 1): Place {
  const calm = reducedMotion();
  const heft = calm ? 0 : s.miss ? 0.45 : 1;
  const p = spot;
  p.k = 1;
  if (s.style === 'peel') {
    // hinged at the foot, each half folds down to its own side
    const a = side * (1.12 * s.p + (calm ? 0 : Math.sin(clamp((s.t - 0.7) / 0.35) * Math.PI) * -0.07));
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    p.x = side * (0.12 + 0.12 * s.p) + 0.7 * sin;
    p.y = 0.7 - 0.7 * cos;
    p.rot = a;
    p.k = 1 - 0.08 * s.p;
  } else if (s.style === 'spin') {
    // both halves whirl round the find and come to hang on either side of it
    const k = calm ? 1 : easeOutCubic(clamp(s.t / 0.95));
    const a = (side < 0 ? Math.PI : 0) + 0.42 - (1 - k) * TAU * 1.4;
    const out = easeOutCubic(clamp(s.t / 0.3));
    const depth = Math.sin(a);
    p.x = Math.cos(a) * 1.08 * out;
    p.y = -0.1 + depth * 0.62 * out + (calm ? 0 : Math.sin(o.time * 1.9 + side) * 0.03);
    p.rot = side * 0.42 + (1 - k) * side * TAU;
    p.k = 0.84 + depth * 0.16;
  } else {
    // a heavy hop off the bench, one small bounce, and a rocking settle
    const hop = s.t < 0.34 ? Math.sin((s.t / 0.34) * Math.PI) * 0.24 : s.t < 0.52 ? Math.sin(((s.t - 0.34) / 0.18) * Math.PI) * 0.05 : 0;
    p.x = side * HALF_SPREAD * s.p;
    p.y = 0.02 * s.q - hop * heft;
    p.rot = side * (HALF_TILT * s.p + Math.sin(s.t * 15) * Math.exp(-s.t * 6) * 0.3 * heft);
  }
  return p;
}

/** The golden track the halves of a spin run round. */
function orbitTrack(ctx: Ctx, o: GeodeDrawOptions, s: SplitState): void {
  const a = clamp(s.t / 0.15) * (0.35 + 0.65 * clamp(1 - (s.t - 0.6) / 0.6));
  ctx.save();
  ctx.translate(o.x, o.y - o.r * 0.1);
  ctx.rotate(0.2);
  ctx.globalAlpha *= a;
  ctx.globalCompositeOperation = 'lighter';
  for (const [w, colour] of [[0.12, 'rgba(255,170,30,0.45)'], [0.045, '#FFD75E'], [0.016, '#FFFFFF']] as const) {
    ctx.beginPath();
    ctx.ellipse(0, 0, o.r * 1.12, o.r * 0.5, 0, 0, TAU);
    ctx.strokeStyle = colour;
    ctx.lineWidth = o.r * w;
    ctx.stroke();
  }
  ctx.restore();
}

/** Whatever is left of the shell, `s.t` seconds after it gave. */
function pieces(ctx: Ctx, o: GeodeDrawOptions, s: SplitState, geo: Geometry): void {
  if (s.style === 'lid') return lidOff(ctx, o, s);
  if (s.style === 'shatter') return shattered(ctx, o, s);
  if (s.style === 'spin') orbitTrack(ctx, o, s);
  halfOfShell(ctx, o, s, -1, geo);
  halfOfShell(ctx, o, s, 1, geo);
}

function halfOfShell(ctx: Ctx, o: GeodeDrawOptions, s: SplitState, side: -1 | 1, geo: Geometry): void {
  const { r } = o;
  const q = s.q;
  const found = halfCrystal(o, side);
  const face = halfSprite(halfLook(o, s.miss, side), bucket(r * dprOf(ctx)));
  ctx.save();
  const at = placeOf(o, s, side);
  ctx.translate(o.x + at.x * r, o.y + at.y * r);
  ctx.rotate(at.rot);
  ctx.scale(at.k, at.k);

  // The outer face of this half, giving way as the stone turns to show its inside.
  const outer = face ? clamp((0.6 - q) * 4) : 1;
  if (outer > 0.02) {
    ctx.save();
    ctx.globalAlpha *= outer;
    ctx.scale(lerp(1, 0.72, q), 1);
    const edge = geo.split.map(([px, py]) => [px * r, py * r] as Pt);
    ctx.beginPath();
    ctx.moveTo(side * r * 2, -r * 1.7);
    for (const [px, py] of edge) ctx.lineTo(px, py);
    ctx.lineTo(side * r * 2, r * 1.4);
    ctx.closePath();
    ctx.clip();
    paintShell(ctx, lookOf(o), r, o);
    // A bright seam along the fresh break.
    ctx.save();
    ctx.scale(r, r);
    ctx.beginPath();
    tracePath(ctx, geo);
    ctx.clip();
    strokeLine(ctx, geo.split, 'rgba(255,246,214,0.6)', 0.05);
    ctx.restore();
    ctx.restore();
  }

  // The opened half turning into view, mirrored for the right side.
  if (face && q > 0.02) {
    ctx.save();
    ctx.scale(-side * lerp(0.45, 1, q), 1);
    ctx.globalAlpha *= clamp(q * 5);
    blitHalf(ctx, face, o.tier, r);
    const mid = META.half[String(o.tier)]?.mid;
    if (mid && !reducedMotion()) {
      // light running round the polished agate, and motes welling out of the hollow
      const rim = pairs(META.half[String(o.tier)]!.face);
      const k = ((o.time * 0.28 + (side + 1) * 0.23) % 1) * rim.length;
      const a = rim[Math.floor(k) % rim.length]!;
      const b = rim[(Math.floor(k) + 1) % rim.length]!;
      const gx = lerp(a[0], b[0], k % 1) * r;
      const gy = lerp(a[1], b[1], k % 1) * r;
      ctx.globalCompositeOperation = 'lighter';
      orb(ctx, gx, gy, r * 0.17, [255, 250, 230], 0.6);
      glint(ctx, gx, gy, r * 0.13, '#FFFFFF', 0.9);
      for (let i = 0; i < (s.miss ? 0 : 5 + RANK[o.crystal.rarity] * 2); i++) {
        const u = (o.time * (0.3 + (i % 3) * 0.08) + i * 0.37 + side * 0.2) % 1;
        const px = (mid[0]! + Math.sin(i * 7.9) * 0.24) * r;
        const py = (mid[1]! + 0.3 - u * 0.95) * r;
        const glow = Math.sin((u + 1) % 1 * Math.PI);
        orb(ctx, px, py, r * 0.07, rgb(found.color2), glow * 0.85);
        glint(ctx, px, py, r * 0.035, '#FFFFFF', glow);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    if (mid) {
      const pulse = 0.82 + 0.18 * Math.sin(o.time * 3 + side);
      ctx.globalCompositeOperation = 'lighter';
      orb(ctx, mid[0]! * r, mid[1]! * r + r * 0.06, r * 0.48, rgb(found.color),
        (s.miss ? 0.05 : s.jackpot ? 0.4 : 0.2) * pulse * glowRoom(found.color), r * 0.55);
      if (!s.miss) {
        for (let i = 0; i < (o.stars >= 2 ? 6 : 4); i++) {
          const a = clamp(Math.sin(o.time * 2.9 + i * 2.3 + side) * 2 - 0.9);
          glint(ctx, (mid[0]! + Math.sin(i * 5.3 + side) * 0.22) * r, (mid[1]! + Math.cos(i * 3.7) * 0.3) * r,
            r * 0.09 * (0.5 + a * 0.5), '#FFFFFF', a);
        }
      }
    }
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
    strokeLine(ctx, [pts[0]!, [x, y], pts[2]!], 'rgba(255,255,255,0.85)', Math.max(0.8, size * 0.18));
    ctx.globalAlpha = 1;
  }
}

/** Broken pieces of the stone on the bench. */
function rubble(ctx: Ctx, o: GeodeDrawOptions, s: SplitState): void {
  const golden = lookOf(o).golden;
  const r = rng(o.seed ^ 0xc41b);
  const count = s.miss ? 11 : 6;
  const floor = o.y + o.r * (FLOOR + 0.04);
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1;
    const tx = side * (0.14 + r() * (s.miss ? 1.25 : 0.62));
    const size = o.r * (0.09 + r() * 0.13) * (s.miss ? 1.15 : 1);
    const k = clamp(s.t / (0.3 + r() * 0.18));
    const x = o.x + tx * o.r * easeOutCubic(k);
    const y = lerp(o.y, floor + (r() - 0.5) * o.r * 0.1, k * k) - Math.sin(k * Math.PI) * o.r * 0.34;
    const spin = (r() - 0.5) * 0.9 + (1 - k) * 5 * side;
    const img = chunkSprite(o.tier, golden, i);
    if (!img) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(spin);
    ctx.drawImage(img, -size, -size, size * 2, size * 2);
    ctx.restore();
  }
}

/** Prism lights circling a Mythic stone, in unit space. */
function mythicOrbit(ctx: Ctx, time: number, front: boolean): void {
  for (let i = 0; i < 7; i++) {
    const a = time * 0.8 + (i * TAU) / 7;
    if (Math.sin(a) >= 0 !== front) continue;
    const col = rgb(PRISM[i % 5]![0]);
    for (let k = 3; k >= 0; k--) {
      const b = a - k * 0.1;
      const x = Math.cos(b) * 1.16;
      const y = -0.06 + Math.sin(b) * 0.3 - Math.cos(b) * 0.14;
      orb(ctx, x, y, 0.13 - k * 0.022, col, 0.9 - k * 0.2);
      if (!k) glint(ctx, x, y, 0.09, '#FFFFFF', 0.95);
    }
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
  ctx.save();
  applyLook(ctx, o);
  pieces(ctx, o, s, geo);
  traitSplit(ctx, o, s.t, HALF_SPREAD * s.p, s.miss);
  ctx.restore();

  // A portrait, or a shattered find, shows its specimen here; in play fxReveal holds it up, once.
  const c = s.miss || s.t > 20 ? clamp((s.t - 0.1) / 0.46) : 0;
  if (c > 0) {
    const scale = easeOutBack(c, 2.3);
    const bob = Math.sin(time * 2.1) * r * 0.016 * clamp(s.t - 0.6);
    const size = r * HERO * (s.miss ? 0.9 : s.jackpot ? 1.07 : 1) * scale;
    const cy = lerp(y + r * 0.45, y + r * 0.14, easeOutCubic(c)) + bob;
    const lit = mixRgb(rgb(o.crystal.color2), [255, 255, 255], 0.35);
    orb(ctx, x, cy - size * 0.05, size * 0.54, lit, (s.miss ? 0.2 : 0.62) * c);
    drawSpecimenSprite(ctx, o.crystal, x, cy, size, r * HERO, s.miss);
  }
  if (s.style !== 'shatter') rubble(ctx, o, s);
  chips(ctx, o, { ...s, t: breakClock(s.t, s.miss ? 0 : rank) }, spec.chips);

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

/** The opened halves of the last rock sliding off and fading as the next one drops. k is 0..1. */
export function drawGeodeExit(ctx: CanvasRenderingContext2D, o: GeodeDrawOptions, k: number): void {
  const px = bucket(o.r * dprOf(ctx));
  // never paint a half just to see it leave
  if (o.splitAge === null || !hasHalf(halfLook(o, o.grade === 'MISS'), px)) return;
  ctx.save();
  ctx.globalAlpha *= (1 - k) * (1 - k);
  ctx.translate(o.x, o.y + o.r * (FLOOR + k * k * 0.5));
  ctx.scale(1 + k * 0.45, 1 - k * 0.12);
  ctx.translate(-o.x, -o.y - o.r * FLOOR);
  applyLook(ctx, o);
  pieces(ctx, o, splitState(o), geometry(o.tier, o.seed));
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
  cachedAura(ctx, o, l, p.alpha);
  traitAura(ctx, o, p.alpha);
  if (isMega(o)) {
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
  ctx.save();
  applyPose(ctx, o, p);
  paintShell(ctx, l, o.r, o);
  gleam(ctx, o, l, geo);
  if (o.spawnAge > SPAWN_TIME * 0.6) shellLife(ctx, o, l);
  traitSkin(ctx, o, geo);
  if (o.spawnAge > SPAWN_TIME * 0.6) {
    ctx.save();
    ctx.scale(o.r, o.r);
    ctx.lineCap = 'round';
    rimRunner(ctx, o, l, geo);
    ctx.restore();
  }
  megaBands(ctx, o, geo);
  megaCracks(ctx, o, l, geo);
  ctx.restore();
  if (geo.kind === 'meteor' && o.spawnAge > SPAWN_TIME) satellites(ctx, o, true);
  tierMotes(ctx, o);
  rarityMotes(ctx, o, l);
  ctx.save();
  ctx.translate(p.dx, p.dy);
  applyLook(ctx, o);
  traitFront(ctx, o);
  ctx.restore();
  ctx.restore();
  warmTrait(o);
}

const waiting = new WeakSet<CanvasRenderingContext2D>();

const SLOT_FOR: Record<Rarity, number> = { COMMON: 0, RARE: 2, EPIC: 4, MYTHIC: 5 };

/** Standalone portrait of a tier's geode for menus and reveal cards. Fits within radius r. */
export function drawGeodePreview(
  ctx: CanvasRenderingContext2D, tier: number, x: number, y: number, r: number, stars: number,
  time: number, opts?: { open?: boolean; locked?: boolean; rarity?: Rarity; golden?: boolean; trait?: RockTrait },
): void {
  const def = getTier(tier);
  const golden = opts?.golden ?? false;
  const rarity = opts?.rarity ?? 'COMMON';
  // Some callers paint once: repaint when a picture that was still decoding arrives.
  const needed = opts?.locked ? [shellName(def.tier, 'COMMON', false)]
    : [shellName(def.tier, rarity, golden), ...(opts?.open ? [`geode/${def.tier}-half`, 'geode/burst'] : []),
      ...(opts?.trait && opts.trait !== 'volatile' ? [`geode/trait-${opts.trait === 'armored' ? 'armor' : opts.trait}`] : [])];
  if (needed.some((n) => !sprite(n)) && !waiting.has(ctx)) {
    waiting.add(ctx);
    const at = ctx.getTransform();
    const fade = ctx.globalAlpha;
    void Promise.all(needed.map((n) => preloadSprites(n))).then(() => {
      waiting.delete(ctx);
      if (needed.some((n) => !sprite(n))) return;
      ctx.save();
      ctx.setTransform(at);
      ctx.globalAlpha = fade;
      ctx.clearRect(x - r * 1.35, y - r * 1.35, r * 2.7, r * 2.7);
      drawGeodePreview(ctx, tier, x, y, r, stars, time, opts);
      ctx.restore();
    });
  }
  const seed = previewSeed(def.tier);
  const s = clamp(Math.round(stars) || 1, 1, 5);
  if (opts?.locked) {
    const rr = r * 0.92;
    ctx.save();
    const pulse = 0.5 + 0.5 * Math.sin(time * 1.6 + tier);
    orb(ctx, x, y, r, [140, 112, 220], 0.34 + pulse * 0.14);
    contactShadow(ctx, x, y + rr * FLOOR, rr * 0.9, 0.5);
    ctx.translate(x, y);
    const img = lockedSprite(def.tier, bucket(rr * dprOf(ctx)));
    if (img) blit(ctx, img, rr);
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
  const rr = open ? r * 0.62 : r * (plain ? 0.9 : 0.8);
  const slot = opts?.rarity ? SLOT_FOR[rarity] : 4;
  const crystal: CrystalDef = CRYSTALS.find((c) => c.tier === def.tier && c.slot === slot) ?? CRYSTALS[0]!;
  const o: GeodeDrawOptions = {
    x, y: y + rr * (open ? 0.13 : plain ? 0.04 : 0.14), r: rr, tier: def.tier, stars: s, seed, crystal, time,
    spawnAge: 30, teaser: null, hitsDone: 0, hitsNeeded: 1, hitAge: null,
    splitAge: open ? 30 : null, grade: open ? 'PERFECT' : null, fever: false, rarity, golden, trait: opts?.trait ?? null,
  };
  drawGeodeBack(ctx, o);
  drawGeodeCore(ctx, o);
  drawGeodeFront(ctx, o);
}
