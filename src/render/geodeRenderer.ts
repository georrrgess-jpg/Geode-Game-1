/**
 * The hero art: nine places, four rarities and the golden geode, with drop-in,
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
  type Fracture, type Geometry, type Material, CUT, FLOOR, GOLD, MATERIALS, buildFracture, buildGeometry, lidEdge, pairs, tracePath,
  traceCrack, wedge,
} from './geodeShell';
import { PRISM, RANK, TONES } from './geodeRarity';
import {
  BOX_TOP, BOX_W, BOX_X, BURST_ROOT, type HalfLook, beamSprite, blit, burstSprite, chunkSprite, halfSprite, hasHalf,
  lockedSprite, MOUTH_BOX, mouthSprite, shellName, tintSprite, warmthOf,
} from './geodeSprites';
import { META } from './geodeMeta';
import { preloadSprites, sprite } from './sprites';
import { drawSpecimenSprite } from './crystalArt';
import { drawTrimmed, scaledCopy } from './blit';
import { easeInOut, hash } from './fxMath';
import { drawTiles, lightTiles, rockHides, STRUCK } from './lightSheet';
import { glintSprite, litShell } from './stageLight';
import { wellSprite } from './fxSprites';
import { heartbeat, traitAura, traitFront, traitArt, traitSkin, traitSplit, warmTrait } from './geodeTraits';

const geometries = new Map<string, Geometry>();

// Where the two halves come to rest: left and right on the cradle, leaning back a little, so the middle is free for the find.
const HALF_SPREAD = 1;
const HALF_TILT = 0.13;
const HALF_SIZE = 0.86;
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

function geometry(tier: number, seed: number, twin = false): Geometry {
  const key = `${tier}|${seed}|${twin ? 2 : 1}`;
  let v = geometries.get(key);
  if (!v) {
    v = buildGeometry(getTier(tier).silhouette, getTier(tier).tier, seed, twin);
    geometries.set(key, v);
    if (geometries.size > 32) geometries.delete(geometries.keys().next().value as string);
  }
  return v;
}

const materialOf = (l: Look): Material => (l.golden ? GOLD : MATERIALS[getTier(l.tier).silhouette]);

const previewSeed = (tier: number): number => tier * 7919 + 17;

const isWarm = (l: Look): boolean => l.warmth !== 0 && l.rarity === 'COMMON' && !l.golden;
/** The stone's picture at the size it is drawn at, in its own shade. Once the stage's light lies on a copy, nobody asks for it. */
function stillOf(img: HTMLImageElement, l: Look, side: number): HTMLImageElement | HTMLCanvasElement {
  const sized = side <= img.naturalWidth * 1.25 ? scaledCopy(img, side, side) : img;
  return isWarm(l) ? warmthOf(sized, l.warmth as -1 | 1) : sized;
}
const litKey = (img: HTMLImageElement, l: Look, side: number): string =>
  `${l.tier}|${shellName(l.tier, l.rarity, l.golden)}|${side <= img.naturalWidth * 1.25 ? Math.round(side) : 0}|${isWarm(l) ? l.warmth : 0}`;

// ---------- The rendered shell ----------
/** The stone itself, around the current origin. A plain shaded stand-in until it has loaded. */
function paintShell(ctx: Ctx, l: Look, r: number, on: GeodeDrawOptions | null = null): void {
  const img = sprite(shellName(l.tier, l.rarity, l.golden));
  if (img && on?.trait === 'twin') {
    const two = tintSprite(l.tier, l.rarity, l.golden, 'twin', bucket(r * dprOf(ctx)));
    if (two) blit(ctx, two, r);
    return;
  }
  if (img) {
    // resampled once to the size it is drawn at: at rest it is then copied pixel for pixel
    const side = BOX_W * r * dprOf(ctx);
    const still = (): HTMLImageElement | HTMLCanvasElement => stillOf(img, l, side);
    // on the stage the stone takes the light of the lamp and of its place
    const lit = on?.look
      ? litShell(litKey(img, l, side), still, l.tier, flipped(on), on.splitAge === null && on.spawnAge > SPAWN_TIME + 0.3 && (on.hitAge ?? 9) > 0.5, on.time)
      : null;
    if (!lit || lit.mix < 1) drawTrimmed(ctx, still(), -BOX_X * r, -BOX_TOP * r, BOX_W * r, BOX_W * r, img);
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

/**
 * Two stars of light at most stand on a waiting rock, in the colour of its rarity, so that its face can be read.
 * One belongs to the ridges, or to the gems of a strap (geodeTraits.ts); tips, pocket and rim take turns at the other.
 */
const TURN = 2.4;
const starColour = (l: Pick<Look, 'golden' | 'rarity'>): string =>
  l.golden ? '#FFE48A' : l.rarity === 'COMMON' ? '#FFFFFF' : TONES[l.rarity].pale;
/** Clear of the stone: motes that drift over it are only light. */
const beside = (o: GeodeDrawOptions, x: number, y: number): boolean => Math.hypot(x - o.x, (y - o.y) * 1.05) > o.r;
/** 0 to 1 while it is this one's turn at the second star, else 0. */
function turnOf(o: GeodeDrawOptions, which: 0 | 1 | 2): number {
  const at = o.time / TURN + (o.seed % 13);
  return Math.floor(at) % 3 === which ? Math.sin((at % 1) * Math.PI) : 0;
}

/** The pocket of crystals breathes with light, and a glint drifts about inside it. */
function windowLight(ctx: Ctx, o: GeodeDrawOptions, l: Look, win: readonly number[]): void {
  const [x, y, rx, ry] = win as [number, number, number, number];
  const calm = reducedMotion();
  const t = o.time + (o.seed % 13);
  const beat = calm ? 0.5 : Math.pow(0.5 + 0.5 * Math.sin(t * 1.9), 1.4);
  const tone = innerTone(l);
  const boost = l.rarity === 'COMMON' && !l.golden ? 1 : 1.3;
  orb(ctx, x, y, rx * 1.75, tone, (0.12 + beat * 0.34) * boost, ry * 1.75);
  orb(ctx, x, y, rx * 0.75, mixRgb(tone, [255, 255, 255], 0.6), 0.08 + beat * 0.4, ry * 0.75);
  const a = calm ? 0.7 : turnOf(o, 1);
  glint(ctx, x + Math.sin(t * 0.5) * rx * 0.62, y + Math.cos(t * 0.7) * ry * 0.55, 0.11 * (0.5 + a * 0.5), starColour(l), a);
}

/** A glint catches the facet ridges one after another. */
function travellingGlints(ctx: Ctx, o: GeodeDrawOptions, l: Look, spots: readonly number[]): void {
  const n = spots.length >> 1;
  if (reducedMotion() || !n || o.trait === 'studded') return;
  const clock = o.time * 0.85;
  const i = (Math.floor(clock) * 5 + (o.seed % 11)) % n;
  const a = Math.pow(Math.sin((clock % 1) * Math.PI), 2);
  const x = spots[i * 2]!;
  const y = spots[i * 2 + 1]!;
  orb(ctx, x, y, 0.13, [255, 250, 235], a * 0.55);
  glint(ctx, x, y, 0.16 * (0.45 + a * 0.55), starColour(l), a);
}

/** The upper edge of each outline, left to right: sorted once, walked every frame. */
const rims = new WeakMap<Geometry, Pt[]>();

/** A star of light sliding along the upper rim. */
function rimRunner(ctx: Ctx, o: GeodeDrawOptions, l: Look, geo: Geometry): void {
  if (reducedMotion() || isMega(o)) return;
  if (turnOf(o, 2) <= 0) return;
  const k = (o.time / TURN + (o.seed % 13)) % 1;
  let rim = rims.get(geo);
  if (!rim) rims.set(geo, rim = geo.outline.filter((p) => p[1] < 0.05).sort((a, b) => a[0] - b[0]));
  if (rim.length < 2) return;
  const at = (u: number): Pt => {
    const f = clamp(u) * (rim.length - 1);
    const a = rim[Math.floor(f)]!;
    const b = rim[Math.min(rim.length - 1, Math.floor(f) + 1)]!;
    // just inside the edge: cards leave little room over the rock
    return [lerp(a[0], b[0], f % 1) * 0.9, lerp(a[1], b[1], f % 1) * 0.9];
  };
  const fade = Math.sin(k * Math.PI);
  const colour = starColour(l);
  strokeLine(ctx, [at(k - 0.2), at(k - 0.13), at(k - 0.06), at(k)], alpha(colour, fade * 0.7), 0.028);
  const [x, y] = at(k);
  orb(ctx, x, y, 0.14, innerTone(l), fade * 0.8);
  glint(ctx, x, y, 0.14 * fade, colour, fade);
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
    if (beside(o, x, y)) glint(ctx, x, y, size * (i % 3 ? 1.1 : 2.2), '#FFFFFF', a);
  }
}

/** Glowing seams breathe and carry sparks; crystal tips twinkle. */
function shellLife(ctx: Ctx, o: GeodeDrawOptions, l: Look): void {
  const fx = META.fx[`${l.tier}-${l.golden ? 'golden' : l.rarity.toLowerCase()}`];
  if (!fx) return;
  if (o.trait === 'twin') return; // its light runs along the waist: see geodeTraits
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
      // a soft light that follows the gap instead of one glow in the middle, which would bleach the crystals
      for (let i = 1; i < v.length; i += 2) orb(ctx, v[i]![0], v[i]![1], 0.24, tone.glow, 0.06 + beat * 0.16);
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
      }
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  const lit = calm ? 0 : turnOf(o, 0);
  const tips = fx.tips.length >> 1;
  if (lit > 0 && tips) {
    const i = Math.floor(t / TURN + (o.seed % 13)) % tips;
    glint(ctx, fx.tips[i * 2]!, fx.tips[i * 2 + 1]!, 0.15 * (0.4 + lit * 0.6), starColour(l), lit);
  }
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

  // (the squash under the hammer is the stage's: renderer.ts)
  if (o.hitAge !== null && o.hitAge < 0.4 && o.hitsDone > 0) {
    const amp = Math.pow(1 - o.hitAge / 0.4, 2) * (calm ? 0.25 : 1);
    p.dx += Math.sin(o.hitAge * 68) * 0.07 * o.r * amp;
  }
  return p;
}

/** Some rocks lie the other way round. A twin never does: each of its colours keeps its own side, whole and open. */
export const flipped = (o: GeodeDrawOptions): boolean => !!o.look?.mirror && o.trait !== 'twin';

/** Move to the geode centre with squash anchored on the resting line. */
function applyPose(ctx: Ctx, o: GeodeDrawOptions, p: Pose): void {
  ctx.translate(o.x + p.dx, o.y + FLOOR * o.r + p.dy);
  ctx.scale(p.sx, p.sy);
  ctx.translate(0, -FLOOR * o.r);
  const turn = p.rot + (o.look?.tilt ?? 0);
  if (turn) ctx.rotate(turn);
  if (o.look) {
    const k = sizeOf(o);
    ctx.scale(flipped(o) ? -k : k, k);
  }
  ctx.globalAlpha *= p.alpha;
}

/** A Mega keeps its own size; any other rock is a little larger or smaller than its kind, and a volatile one is swollen. */
const sizeOf = (o: GeodeDrawOptions): number => (o.look && !isMega(o) ? o.look.scale : 1) * (o.trait === 'volatile' ? 1.05 : 1);

/** The same size and side for what stands upright on the resting line: the opened pieces and their trimmings. */
function applyLook(ctx: Ctx, o: GeodeDrawOptions): void {
  if (!o.look) return;
  const k = sizeOf(o);
  ctx.translate(o.x, o.y + FLOOR * o.r);
  ctx.scale(flipped(o) ? -k : k, k);
  ctx.translate(-o.x, -o.y - FLOOR * o.r);
}

function contactShadow(ctx: Ctx, x: number, y: number, w: number, a: number): void {
  orb(ctx, x, y, w * 1.05, [38, 18, 8], a * 0.72, w * 0.18);
  orb(ctx, x, y, w * 0.72, [30, 12, 6], a * 0.8, w * 0.1);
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
  if (isMega(o)) {
    // Mega-Geode: a heavy, breathing orange aura.
    const slow = 0.5 + 0.5 * Math.sin(time * 3.2);
    orb(ctx, x, y, r * (1.55 + slow * 0.1), [255, 130, 40], (0.55 + slow * 0.22) * a);
  }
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
let auraShape = '';
let auraTiles: number[] = [];
/** The shell is turning to glass: what stands behind it is seen through it. The stage says so. */
let glassy = false;
export const setGlassy = (on: boolean): void => void (glassy = on);

/**
 * The aura of a golden, a Mega or a rare stone is wide, turning layers of light. At rest they
 * are painted together onto one canvas a few times a second, and that is copied each frame, but for
 * what lies behind the stone itself.
 */
function cachedAura(ctx: Ctx, o: GeodeDrawOptions, l: Look, a: number): void {
  const lit = l.golden || l.rarity !== 'COMMON' || isMega(o);
  // a still portrait (no frames to save) and the drop-in's fade are painted directly
  if (!lit || a < 0.999 || o.seed === previewSeed(o.tier)) return aura(ctx, o, l, a);
  const k = dprOf(ctx) * AURA_SCALE;
  const half = Math.ceil(o.r * AURA_REACH * k);
  const key = `${Math.floor(o.time * AURA_HZ)}|${l.rarity}|${l.golden ? 1 : 0}|${isMega(o) ? 1 : 0}|${o.r}|${k}`;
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
  // it lands: until it stands nothing is hidden behind it
  const stands = o.spawnAge > SPAWN_TIME * 1.5 && !glassy;
  const shell = stands ? shellName(o.tier, l.rarity, l.golden) : '';
  const size = Math.min(1, sizeOf(o)) * (o.hitAge !== null && o.hitAge < 0.4 ? STRUCK : 1);
  const shape = `${half}|${l.rarity}|${shell}|${size}`;
  if (shape !== auraShape) {
    auraShape = shape;
    const u = o.r * k;
    const foot = { x: half, y: half + u * 0.73, rx: u * 1.3, ry: u * 0.34 };
    auraTiles = lightTiles(half * 2, half * 2, [
      { x: half, y: half - u * 0.05, rx: u * 1.74, ry: u * 1.74 }, ...(l.rarity === 'EPIC' || l.rarity === 'MYTHIC' ? [foot] : []),
    ], stands ? rockHides(shell, half, half, u, size) : null);
  }
  drawTiles(ctx, auraCanvas, auraTiles, o.x - half / k, o.y - half / k, 1 / k);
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

/** Little rocks circling the floating meteor: they fade as they come before it, its face stays clear. */
function satellites(ctx: Ctx, o: GeodeDrawOptions, front: boolean): void {
  const img = sprite('geode/8-common');
  if (!img) return;
  for (let i = 0; i < 3; i++) {
    const a = o.time * 0.75 + (i * TAU) / 3 + (o.seed % 7);
    const s = Math.sin(a);
    if (s >= 0 !== front) continue;
    const seen = front ? clamp((Math.abs(Math.cos(a)) * 1.24 - 0.98) / 0.14) : 1;
    if (seen <= 0) continue;
    const x = o.x + Math.cos(a) * o.r * 1.24;
    const y = o.y - o.r * 0.06 + s * o.r * 0.28 - Math.cos(a) * o.r * 0.24;
    const size = o.r * (0.34 - i * 0.06) * (1 + s * 0.2);
    ctx.save();
    ctx.globalAlpha *= seen;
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
    if (beside(o, x, y)) glint(ctx, x, y, s, '#FFFFFF', a * 0.85);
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

/** The shell answering the last blow. The stage sets it while a break is on; seconds of the split's own clock. */
export interface Strain {
  t: number;
  /** When the shell gives. */
  hold: number;
  /** How many cracks run: one, two that race, or (more than two) a whole net. */
  cracks: number;
  /** Their light: white for a plain stone. */
  color: string;
  /** 0 to 1: how strongly they glow. */
  glow: number;
}
let strain: Strain | null = null;
export const setStrain = (s: Strain | null): void => {
  strain = s;
};

/** Where the head lands, in radii from the rock's centre on the screen (shared/layout.ts). */
const CONTACT: Pt = [0.42, -0.52];
const fractures = new Map<string, Fracture>();

/** How this rock will come apart: the cracks that run over it and the pieces they cut. */
function fractureOf(o: GeodeDrawOptions, style: BreakStyle): Fracture {
  const flip = flipped(o) ? -1 : 1;
  const tilt = o.look?.tilt ?? 0;
  const key = `${style}|${o.seed}|${o.tier}|${flip}|${tilt}`;
  let f = fractures.get(key);
  if (!f) {
    // the blow, seen in the stone's own frame
    const cos = Math.cos(-tilt);
    const sin = Math.sin(-tilt);
    const k = sizeOf(o);
    const from: Pt = [((CONTACT[0] * cos - CONTACT[1] * sin) / k) * flip, (CONTACT[0] * sin + CONTACT[1] * cos) / k];
    f = buildFracture(style, o.seed, from, geometry(o.tier, o.seed, o.trait === 'twin'));
    fractures.set(key, f);
    if (fractures.size > 12) fractures.delete(fractures.keys().next().value as string);
  }
  return f;
}

/** A crack: a dark split that runs thin towards its tip, with light in its depth. */
function crackLine(ctx: Ctx, pts: readonly Pt[], k: number, color: string, width: number, glowing: number): void {
  if (k <= 0) return;
  const base = ctx.globalAlpha;
  const fill = (tone: string, w: number, a: number): void => {
    ctx.globalAlpha = base * a;
    ctx.fillStyle = tone;
    ctx.beginPath();
    traceCrack(ctx, pts, k, w);
    ctx.fill();
  };
  if (glowing > 0) {
    ctx.globalCompositeOperation = 'lighter';
    fill(color, width * 5, 0.34 * glowing);
    ctx.globalCompositeOperation = 'source-over';
  }
  fill(INK, width * 1.9, 0.9);
  fill(color, width, 1);
  if (glowing > 0) fill('#FFFFFF', width * 0.45, 0.9);
  ctx.globalAlpha = base;
}

/** Seams of light that run on from edge to edge: ink on both sides, so they read on pale stone and dark. */
function crackLines(ctx: Ctx, color: string, width: number, glowing: number, trace: () => void): void {
  const base = ctx.globalAlpha;
  const line = (stroke: string, w: number, a: number): void => {
    ctx.globalAlpha = base * a;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = w;
    ctx.beginPath();
    trace();
    ctx.stroke();
  };
  if (glowing > 0) {
    ctx.globalCompositeOperation = 'lighter';
    line(color, width * 3.4, 0.3 * glowing);
    ctx.globalCompositeOperation = 'source-over';
  }
  line(INK, width * 1.9, 0.92);
  line(color, width * 1.1, 1);
  ctx.globalAlpha = base;
}

/** The shell answers: a flash where it was struck, and cracks that run from there along the very line it will part on. */
function strainCracks(ctx: Ctx, o: GeodeDrawOptions, geo: Geometry): void {
  const s = strain!;
  const f = fractureOf(o, styleOf(o));
  const net = s.cracks > 2;
  // the cracks arrive a moment before the shell gives, and stand still
  const run = clamp(s.t / Math.max(0.02, Math.min(s.hold - 0.04, net ? 0.34 : 0.11)));
  // a plain stone too is lit from within, in the colour of what lies in it
  const plain = s.glow <= 0 && o.grade !== 'MISS';
  const colour = plain ? css(splitTone(o)) : s.color;
  const shine = plain ? 0.8 : s.glow;
  withShellClip(ctx, geo, o.r, () => {
    const flash = reducedMotion() ? 0 : clamp(1 - s.t / 0.11);
    if (flash > 0) {
      const [x, y] = f.routes[0]![0]!;
      ctx.globalCompositeOperation = 'lighter';
      orb(ctx, x, y, 0.5 + 0.7 * (1 - flash), mixRgb(splitTone(o), [255, 255, 255], 0.5), 0.85 * flash);
      ctx.globalCompositeOperation = 'source-over';
    }
    if (run <= 0) return;
    for (let i = 0; i < f.web.length; i += net ? 1 : 2) {
      const w = f.web[i]!;
      crackLine(ctx, w.pts, clamp((run - (net ? 0.35 : 0.3) - w.at * 0.4) / 0.25), colour, net ? 0.034 : 0.026, shine * 0.6);
    }
    const main = net ? clamp(run / 0.5) : easeOutCubic(run);
    if (s.cracks > 1) crackLine(ctx, f.routes[1]!, main ** 0.8 * 0.98, colour, 0.044, shine);
    // it opens a little wider as the shell is about to give
    crackLine(ctx, f.routes[0]!, main, colour, 0.05 + 0.03 * clamp((s.t - s.hold + 0.07) / 0.07), shine);
  });
}

/** A spin: how far round the rock is (radians) `t` seconds after the contact. It faces us again as the shell gives. */
const spinTurn = (t: number, hold: number): number => {
  const k = clamp(t / Math.max(0.05, hold));
  return TAU * (hold > 0.3 ? 2 : 1) * k * (0.4 + 0.6 * k);
};
/** How wide the stone looks at that angle; negative while its back is to us. */
const spinWide = (a: number): number => {
  const c = Math.cos(a);
  return (c < 0 ? -1 : 1) * (0.76 + 0.24 * Math.abs(c));
};

/** Glowing seams that wind down round the turning stone. */
function spinSeams(ctx: Ctx, o: GeodeDrawOptions, geo: Geometry, turn: number, color: string, n: number, a: number): void {
  if (a <= 0) return;
  withShellClip(ctx, geo, o.r, () => {
    ctx.globalAlpha *= a;
    crackLines(ctx, color, 0.055, 1, () => {
      for (let i = 0; i < n; i++) {
        const drop = (0.24 + (turn / TAU) * 0.62 + i / n) % 1;
        for (let j = 0; j <= 8; j++) {
          const w = -1 + j / 4;
          const y = -1.1 + drop * 2 + Math.asin(w) * 0.24 + (j % 2 ? 0.035 : -0.035);
          if (j) ctx.lineTo(w, y);
          else ctx.moveTo(w, y);
        }
      }
    });
  });
}

/** A round brass head at (x, y): its shade, a dark rim, the brass, and the lamp on its upper left. */
function brassHead(ctx: Ctx, x: number, y: number, r: number): void {
  for (const [d, k, col] of [[0.2, 1.2, 'rgba(20,6,2,0.55)'], [0, 1.12, '#2A130C'], [0, 0.92, '#A8620C'], [-0.1, 0.76, '#FFC53F'], [-0.3, 0.32, '#FFF6CC']] as const) {
    ctx.beginPath();
    ctx.arc(x + d * r * 0.7, y + d * r, r * k, 0, TAU);
    ctx.fillStyle = col;
    ctx.fill();
  }
}

/** Iron straps hanging round the belly of a Mega-Geode, bolted where they cross. Each hit snaps one. */
function megaBands(ctx: Ctx, o: GeodeDrawOptions, geo: Geometry): void {
  if (!isMega(o)) return;
  const straps: Array<[number, number, number, number, number]> = [
    [-1.2, -0.5, 1.2, 0.44, 0.3], [-1.2, 0.42, 1.2, -0.46, 0.3],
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
      // warm dark iron: its shade on the rock, the edge, the body, and the upper edge in the lamp
      path(0.055, 'rgba(20,6,2,0.42)', 0.18);
      path(0, '#2A130C', 0.172);
      path(0, '#4A3428', 0.13);
      path(0.034, '#38241A', 0.05);
      path(-0.05, '#C98A2E', 0.024);
      path(-0.058, '#FFD98A', 0.008);
      // closer together towards the sides, where the band goes round the rock
      for (const t of [0.15, 0.3, 0.5, 0.7, 0.85]) {
        const u = 1 - t;
        brassHead(ctx, u * u * x0 + 2 * u * t * mx + t * t * x1, u * u * y0 + 2 * u * t * my + t * t * y1, 0.036);
      }
    });
    // the boss holds both, so it goes with the first
    if (o.hitsDone < 1) {
      const y = straps.reduce((sum, [, y0, , y1, bow]) => sum + (y0 + y1) / 2 + (bow + 0.14) / 2, 0) / 2;
      brassHead(ctx, 0, y, 0.115);
      ctx.beginPath();
      ctx.arc(-0.008, y - 0.012, 0.062, 0, TAU);
      ctx.strokeStyle = 'rgba(122,63,6,0.75)';
      ctx.lineWidth = 0.014;
      ctx.stroke();
    }
  });
}

/** Chips knocked out of a rock that takes more than one blow: one more for each hit. Golden, mythic and twin rocks crack only. */
function scars(ctx: Ctx, o: GeodeDrawOptions, l: Look): boolean {
  if (o.hitsNeeded < 2 || l.golden || l.rarity === 'MYTHIC' || o.trait === 'twin' || o.trait === 'armored') return false;
  let seen = false;
  for (let i = 1; i <= 3; i++) {
    const img = sprite(`geode/${l.tier}-scar${i}`); // asked for while the rock is whole, so it is decoded by the first blow
    if (!img || i > o.hitsDone) continue;
    seen = true;
    ctx.save();
    if (i === Math.min(3, o.hitsDone)) ctx.globalAlpha *= clamp((o.hitAge ?? 1) / 0.05);
    drawTrimmed(ctx, img, -BOX_X * o.r, -BOX_TOP * o.r, BOX_W * o.r, BOX_W * o.r);
    ctx.restore();
  }
  return seen;
}

function megaCracks(ctx: Ctx, o: GeodeDrawOptions, l: Look, geo: Geometry): void {
  // a rock that opens at one blow has cracks of its own (strainCracks)
  const chipped = scars(ctx, o, l);
  const stage = o.hitsNeeded > 1 ? Math.min(2, o.hitsDone) : 0;
  if (stage <= 0) return;
  // from an Epic on the crack burns in the crystal's own colour: it is seen before the stone gives
  const tone = l.golden ? GOLD_GLOW : l.rarity === 'COMMON' ? rgb(materialOf(l).energy)
    : l.rarity === 'RARE' ? TONES.RARE.glow : rgb(o.crystal.color);
  const rare = !l.golden && (l.rarity === 'EPIC' || l.rarity === 'MYTHIC');
  const colour = css(tone);
  const core = rare ? css(mixRgb(tone, [255, 255, 255], 0.72)) : '#FFFBEA';
  const age = o.hitAge ?? 10;
  const grow = easeOutCubic(clamp(age / 0.16));
  const flash = clamp(1 - age / 0.3);
  const pulse = 0.85 + 0.15 * Math.sin(o.time * 9);
  const width = (stage === 1 ? 0.036 : 0.062) * (rare ? (stage === 1 ? 1.7 : 1.1) : chipped ? 0.7 : 1) * (1 + flash * 0.4);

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
      crackPath(ctx, reveal(b.pts, b.stage === stage ? grow : 1), colour, core, width * (rare ? 0.55 : 0.7), pulse, 0.1);
    }
    crackPath(ctx, reveal(main, mainK), colour, core, width, pulse, stage === 1 ? 0.2 : 0.8);
    if (strain) {
      // the last blow: white fire runs down the whole of it, from end to end
      const run = clamp(strain.t / Math.max(0.05, strain.hold * 0.75));
      ctx.globalCompositeOperation = 'lighter';
      strokeLine(ctx, reveal(geo.split, run), css(tone, 0.55), 0.3);
      ctx.globalCompositeOperation = 'source-over';
      strokeLine(ctx, reveal(geo.split, run), '#FFE9A0', 0.13);
      strokeLine(ctx, reveal(geo.split, run), '#FFFFFF', 0.075);
    }
    if (stage === 2) {
      // The shell is coming apart: a widening seam of light.
      const seam = geo.split.map(([x, y], i) => [x - 0.035 - (i % 3) * 0.012, y] as Pt);
      const back = geo.split.map(([x, y], i) => [x + 0.035 + (i % 2) * 0.016, y] as Pt).reverse();
      fillPoly(ctx, [...seam, ...back], alpha('#FFF6D0', 0.45 * pulse * grow));
    }
  });
  if (stage === 2) {
    for (const [x, y] of [[0.02, -0.82], [-0.68, 0.02], [0.7, 0.18]] as const) {
      glint(ctx, x * o.r, y * o.r, o.r * 0.13 * (1 + Math.sin(o.time * 8 + x * 9) * 0.3), '#FFF8DC', 0.9);
    }
  }
}

/** A band of light wanders over the shell now and then, and leaves a star where it goes. */
function gleam(ctx: Ctx, o: GeodeDrawOptions, l: Look, geo: Geometry): void {
  if (reducedMotion() || o.spawnAge < 0.6) return;
  const period = l.golden ? 2.2 : o.stars >= 4 ? 2.8 : 3.6;
  const k = ((o.time + (o.seed % 97) / 40) % period) / 1.05;
  if (k >= 1) return;
  const go = k * k * (3 - 2 * k);
  const x = lerp(-1.7, 1.7, go);
  withShellClip(ctx, geo, o.r, () => {
    ctx.rotate(0.55);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= (l.golden ? 0.9 : 0.62) * Math.min(1, Math.sin(k * Math.PI) * 1.6);
    ctx.drawImage(glintSprite(l.golden || o.stars >= 4), x - 0.46, -1.6, 0.92, 3.2);
  });
}

/** Dust turning in the light of the lamp: it comes from the upper left, and shows only where the light falls. */
function lampDust(ctx: Ctx, o: GeodeDrawOptions): void {
  if (reducedMotion() || o.spawnAge < SPAWN_TIME) return;
  const show = clamp((o.spawnAge - SPAWN_TIME) / 0.6);
  for (let i = 0; i < 9; i++) {
    const k = (o.time * (0.045 + 0.03 * hash(i * 3.3)) + hash(i * 7.7)) % 1;
    const x = -1.45 + 2.5 * hash(i * 5.1) + 0.45 * k + 0.07 * Math.sin(o.time * 0.7 + i * 2);
    const y = -1.15 + 1.75 * k + 0.05 * Math.sin(o.time * 0.9 + i);
    // each glows as it turns its flat side to the lamp
    const turn = 0.35 + 0.65 * Math.sin(o.time * (0.8 + hash(i) * 0.9) + i * 1.9) ** 2;
    const size = o.r * (0.018 + 0.02 * hash(i * 9.3));
    orb(ctx, o.x + x * o.r, o.y + y * o.r, size * 2.4, [255, 236, 196], Math.sin(k * Math.PI) * turn * show * 0.8);
  }
}

// ---------- Split ----------
interface SplitState {
  t: number;
  /** How far the halves have gone to their sides. */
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

/** When a half lands on the cradle (s after the shell gave). */
export const HALF_LANDS = 0.3;
/** How far it has gone to its side, and how far its cut face has turned to us, `t` seconds after it let go. */
const parted = (t: number): number => easeOutCubic(clamp((t - 0.06) / (HALF_LANDS - 0.06)));
const turned = (t: number): number => easeOutBack(clamp((t - 0.05) / 0.24), 1.5);

function splitState(o: GeodeDrawOptions): SplitState {
  const t = o.splitAge ?? 0;
  return {
    t,
    p: parted(t),
    q: clamp(turned(t)),
    a: easeOutCubic(clamp((t - 0.06) / 0.4)),
    miss: o.grade === 'MISS',
    jackpot: o.grade === 'JACKPOT',
    style: styleOf(o),
  };
}

/** How the light escalates with rarity. */
const BLAZE = [
  { glow: 0.42, size: 1.5, rays: 0, sparks: 5, pillar: 0 },
  { glow: 0.62, size: 1.65, rays: 8, sparks: 8, pillar: 0.5 },
  { glow: 0.78, size: 1.8, rays: 12, sparks: 11, pillar: 0.7 },
  { glow: 0.92, size: 1.95, rays: 18, sparks: 15, pillar: 0.95 },
];

function splitTone(o: GeodeDrawOptions): RGB {
  const rarity = o.crystal.rarity;
  if (o.golden) return GOLD_GLOW;
  // an Epic glows in its crystal's own colour while it is in play; purple stays on its badge
  if (rarity === 'EPIC' && o.look) return mixRgb(rgb(o.crystal.color), [255, 255, 255], 0.2);
  return rarity === 'COMMON' ? mixRgb(rgb(o.crystal.color), [255, 236, 196], 0.55) : TONES[rarity].glow;
}

/** The same as light: a white one gets a breath of blue, or it turns grey as it fades. */
function wellTone(o: GeodeDrawOptions): RGB {
  const c = splitTone(o);
  return Math.max(...c) - Math.min(...c) < 60 ? mixRgb(c, [120, 190, 255], 0.55) : c;
}

const css6 = (c: RGB): string => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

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
    const hex = css6(mixRgb(colour, [255, 255, 255], 0.3));
    beams(ctx, x, cy, r * 1.9 * lerp(0.6, 1, s.a), spec.rays, time * 0.24,
      mythic ? ['#FFD454', PRISM[0]![0], '#FFD454', PRISM[1]![0], '#FFD454', PRISM[3]![0]] : [hex], (rank === 1 ? 0.5 : 0.75) * strength);
  }
  if (s.jackpot && s.t > 20) {
    beams(ctx, x, cy, r * 1.9 * lerp(0.5, 1, s.a), 14, -time * 0.5, ['#FFD84A', '#FFFBE8'], 0.7 * s.a);
  }
  // (a portrait's ring; in play stars stand there: fxRarity)
  if (mythic && s.t > 20) {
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
  orb(ctx, x, y, r * 0.4, lit, (0.4 + column * 0.3) * dim, r * 0.95);
  orb(ctx, x, y + r * 0.12, r * 0.62, mixRgb(rgb(o.crystal.color), [255, 255, 255], 0.2), 0.45 * s.a * dim);
  // light wells out of the opening while the two parts are on their way
  const shine = s.miss || s.t > 20 ? 0 : clamp(s.t / 0.05) * clamp((0.75 - s.t) / 0.5);
  if (shine > 0) {
    const go = easeOutCubic(clamp(s.t / 0.22));
    const tall = r * (1 + 0.85 * go);
    // it thins out as it goes
    const wide = r * (0.6 + 1.25 * go) * (0.35 + 0.65 * shine);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= shine;
    ctx.drawImage(wellSprite(css6(wellTone(o))), x - wide / 2, y + r * 0.76 - tall, wide, tall);
    ctx.restore();
  }
  // (a portrait has its cluster standing in the stone; in play the shell opens alone, and the find follows)
  const k = s.t > 20 ? 1 : 0;
  if (k > 0 && !s.miss) {
    const unit = burstUnit(o) * easeOutBack(k, 2) * (s.jackpot ? 1.07 : 1);
    const img = burstSprite(o.crystal, burstPx(ctx, o));
    if (img) {
      drawTrimmed(ctx, img, x - BOX_X * unit, y + r * 0.34 - (BOX_TOP + BURST_ROOT) * unit, BOX_W * unit, BOX_W * unit,
        sprite('geode/burst') ?? img);
    }
  }
  if (s.jackpot) orb(ctx, x, y, r * 0.8, [255, 246, 200], 0.45 * s.a);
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
/** The opening the lid leaves (radii). */
const MOUTH_RX = 0.86;
const MOUTH_RY = 0.25;

interface Lip {
  pts: Pt[];
  /** Middle and half size of the opening. */
  x: number;
  y: number;
  rx: number;
  ry: number;
}
const lips = new Map<number, Lip | null>();

/** Where this place's rock is cut when its lid comes off. Null: no picture of it, the drawn opening stands in. */
function lipOf(tier: number): Lip | null {
  let l = lips.get(tier);
  if (l === undefined) {
    const flatPts = META.bowl[String(tier)]?.lip;
    l = null;
    if (flatPts) {
      const pts = pairs(flatPts);
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      l = { pts, x: (x0 + x1) / 2, y: (y0 + y1) / 2, rx: (x1 - x0) / 2, ry: (y1 - y0) / 2 };
    }
    lips.set(tier, l);
  }
  return l && sprite(`geode/${tier}-bowl`) ? l : null;
}

/**
 * The hollow seen from above, in radii: this place's own agate and druse, squeezed to rx by ry. `down` turns it
 * over, for the underside of the lid.
 */
function mouth(ctx: Ctx, o: GeodeDrawOptions, x: number, y: number, rx: number, ry: number, down = false): void {
  const lip = lipOf(o.tier);
  const img = lip && mouthSprite(halfLook(o, false), bucket(o.r * dprOf(ctx)));
  if (!lip || !img) return drawnMouth(ctx, o, x, y, rx, ry);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx / lip.rx, ((down ? -1 : 1) * ry) / lip.ry);
  ctx.translate(-lip.x, -lip.y);
  ctx.drawImage(img, ...MOUTH_BOX);
  ctx.restore();
}

/** The same without its picture: a rim of agate round a bed of crystal. */
function drawnMouth(ctx: Ctx, o: GeodeDrawOptions, x: number, y: number, rx: number, ry: number): void {
  const l = lookOf(o);
  const stone = materialOf(l);
  const rim = l.golden ? '#FFD45C' : l.rarity !== 'COMMON' ? TONES[l.rarity].body : stone.light;
  const bands: ReadonlyArray<readonly [number, string]> = [
    [1, '#2A130C'], [0.96, rim], [0.86, stone.base], [0.8, stone.hi], [0.72, o.crystal.color], [0.5, o.crystal.color2],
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
  const lip = lipOf(o.tier);
  if (lip) {
    // from the left end round the front to the right; the lid was sitting on that very line
    for (let i = lip.pts.length / 2; i >= 0; i--) ctx.lineTo(lip.pts[i]![0], lip.pts[i]![1]);
    return;
  }
  const n = 12;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const x = -MOUTH_RX + 2 * MOUTH_RX * u;
    // the front lip of the bowl dips towards us; the lid's edge runs straight
    const dip = front ? MOUTH_RY * Math.sqrt(Math.max(0, 1 - (x / MOUTH_RX) ** 2)) : 0;
    ctx.lineTo(x, lidEdge(o.seed, i) + dip * 0.92);
  }
}

/** A rock that opens like a pot: its cap goes to this side, the bowl to the other. */
const capSide = (o: GeodeDrawOptions): -1 | 1 => (o.seed & 1 ? 1 : -1);

/** The lower part of a shell whose cap came off: it slides aside, lands and leans towards the find, its hollow open to us. */
function bowlOf(ctx: Ctx, o: GeodeDrawOptions, s: SplitState, side: -1 | 1): void {
  const { r } = o;
  const at = placeOf(s, side, s.t);
  ctx.save();
  ctx.translate(o.x + at.x * r, o.y + (FLOOR + at.y) * r);
  // (it leans the other way than a half does: to the middle)
  ctx.rotate(at.rot - side * (BOWL_LEAN + HALF_TILT) * s.p);
  ctx.scale(at.sx * r, at.sy * r);
  ctx.translate(0, -FLOOR);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-2, 2);
  ctx.lineTo(-2, CUT);
  tornEdge(ctx, o, true);
  ctx.lineTo(2, CUT);
  ctx.lineTo(2, 2);
  ctx.closePath();
  ctx.clip();
  ctx.scale(1 / r, 1 / r);
  paintShell(ctx, lookOf(o), r, o);
  ctx.restore();
  const lip = lipOf(o.tier);
  if (lip) mouth(ctx, o, lip.x, lip.y, lip.rx, lip.ry);
  else mouth(ctx, o, 0, CUT, MOUTH_RX, MOUTH_RY);
  const meta = META.bowl[String(o.tier)];
  if (lip && meta) {
    ctx.scale(1 / r, 1 / r);
    faceLight(ctx, o, s, side, s.t, reducedMotion(), { face: meta.lip, cave: meta.cave, mid: meta.mid }, o.crystal, 0.5);
  }
  ctx.restore();
}
const BOWL_LEAN = 0.2;

/** The halves of a Mega draw together as they fall, or they would bury the bench. */
const MEGA_HEAP = 0.72;
const heapOf = (o: GeodeDrawOptions, t: number): number => (isMega(o) ? lerp(1, MEGA_HEAP, easeInOut(clamp(t / 0.34))) : 1);

function heap(ctx: Ctx, o: GeodeDrawOptions, t: number): void {
  const k = heapOf(o, t);
  if (k === 1) return;
  ctx.translate(o.x, o.y + o.r * FLOOR);
  ctx.scale(k, k);
  ctx.translate(-o.x, -o.y - o.r * FLOOR);
}

/** Seconds since this half let go. Some shells open one side after the other. */
function halfClock(o: GeodeDrawOptions, s: SplitState, side: -1 | 1): number {
  const late = s.style === 'peel' && side === (o.seed & 1 ? 1 : -1) ? 0.075 : 0;
  return s.t - late;
}

interface Place {
  /** Its foot, in radii from where the whole stone stood. */
  x: number;
  y: number;
  rot: number;
  sx: number;
  sy: number;
}
const spot: Place = { x: 0, y: 0, rot: 0, sx: 1, sy: 1 };

/**
 * Where one half is `t` seconds after it let go. It gapes on its foot like a book, is thrown to its side in a small
 * arc, lands with its weight and rocks until it is still.
 */
export function placeOf(s: Pick<SplitState, 'style' | 'miss'>, side: -1 | 1, t: number, cap = false): Place {
  const calm = reducedMotion();
  const heft = calm ? 0 : s.miss ? 0.45 : 1;
  const p = parted(t);
  const high = s.style === 'shatter' || s.style === 'spin' || cap ? 0.26 : 0.15;
  const gape = easeOutCubic(clamp(t / 0.1)) * (1 - clamp((t - 0.1) / 0.16)) * heft;
  const fly = clamp((t - 0.06) / (HALF_LANDS - 0.06));
  const land = t - HALF_LANDS;
  const hop = land < 0 ? Math.sin(fly * Math.PI) * high : land < 0.13 ? Math.sin((land / 0.13) * Math.PI) * 0.035 : 0;
  const rock = land > 0 ? Math.sin(land * 15) * Math.exp(-land * 5.5) * 0.17 * heft : 0;
  const give = land > 0 ? Math.cos(land * 34) * Math.exp(-land * 16) * 0.09 * heft : -0.04 * Math.sin(fly * Math.PI) * heft;
  spot.rot = side * (0.26 * gape + HALF_TILT * p + rock);
  // it rolls on its round foot as it rocks
  spot.x = side * (HALF_SPREAD * p + 0.04 * gape + rock * 0.5);
  spot.y = -hop * heft;
  const k = lerp(1, HALF_SIZE, p);
  spot.sx = k * (1 + give * 0.6);
  spot.sy = k * (1 - give);
  return spot;
}

/** Whatever is left of the shell, `s.t` seconds after it gave. */
function pieces(ctx: Ctx, o: GeodeDrawOptions, s: SplitState, geo: Geometry): void {
  ctx.save();
  heap(ctx, o, s.t);
  applyLook(ctx, o);
  if (s.style === 'lid') {
    bowlOf(ctx, o, s, capSide(o) < 0 ? 1 : -1);
    halfOfShell(ctx, o, s, capSide(o), geo);
  } else {
    halfOfShell(ctx, o, s, -1, geo);
    halfOfShell(ctx, o, s, 1, geo);
  }
  ctx.restore();
}

function halfOfShell(ctx: Ctx, o: GeodeDrawOptions, s: SplitState, side: -1 | 1, geo: Geometry): void {
  const { r } = o;
  const t = halfClock(o, s, side);
  const wide = turned(t);
  const q = clamp(wide);
  const calm = reducedMotion();
  const found = halfCrystal(o, side);
  const face = halfSprite(halfLook(o, s.miss, side), bucket(r * dprOf(ctx)));
  ctx.save();
  const cap = s.style === 'lid';
  const at = placeOf(s, side, t, cap);
  ctx.translate(o.x + at.x * r, o.y + (FLOOR + at.y) * r);
  ctx.rotate(at.rot);
  ctx.scale(at.sx, at.sy);
  ctx.translate(0, -FLOOR * r);

  // The outer face of this half, narrowing as the stone turns to show its inside.
  const outer = face ? clamp((0.62 - q) * 5) : 1;
  if (outer > 0.02) {
    ctx.save();
    ctx.globalAlpha *= outer;
    ctx.translate(side * r * 0.5 * q, 0);
    ctx.scale(lerp(1, 0.6, q), 1);
    ctx.beginPath();
    if (cap) {
      ctx.scale(r, r);
      ctx.moveTo(-2, -2);
      ctx.lineTo(-2, CUT);
      tornEdge(ctx, o, false);
      ctx.lineTo(2, CUT);
      ctx.lineTo(2, -2);
      ctx.scale(1 / r, 1 / r);
    } else {
      ctx.moveTo(side * r * 2, -r * 1.7);
      for (const [px, py] of geo.split) ctx.lineTo(px * r, py * r);
      ctx.lineTo(side * r * 2, r * 1.4);
    }
    ctx.closePath();
    ctx.clip();
    paintShell(ctx, lookOf(o), r, o);
    // the fresh break burns with the light from inside
    ctx.save();
    ctx.scale(r, r);
    ctx.beginPath();
    tracePath(ctx, geo);
    ctx.clip();
    if (cap) { /* its edge is the lip of the bowl, which has a rim of its own */ }
    else if (s.miss) strokeLine(ctx, geo.split, materialOf(lookOf(o)).deep, 0.08);
    else {
      const tone = splitTone(o);
      ctx.globalCompositeOperation = 'lighter';
      strokeLine(ctx, geo.split, css(tone, 0.3), 0.34);
      strokeLine(ctx, geo.split, css(tone, 0.6), 0.14);
      ctx.globalCompositeOperation = 'source-over';
      strokeLine(ctx, geo.split, '#FFFDF2', 0.045);
    }
    ctx.restore();
    ctx.restore();
  }

  // The opened half turning into view, mirrored for the right side.
  if (face && wide > 0.1) {
    ctx.save();
    ctx.scale(-side * lerp(0.34, 1, wide), 1);
    ctx.globalAlpha *= clamp((q - 0.1) * 5);
    blitHalf(ctx, face, o.tier, r);
    const meta = META.half[String(o.tier)];
    if (meta) faceLight(ctx, o, s, side, t, calm, meta, found);
    ctx.restore();
  }
  ctx.restore();
}

/** What moves on an opened face: the blaze it opens with, a wave of glitter over the druse, and quieter light for as long as it lies there. */
function faceLight(
  ctx: Ctx, o: GeodeDrawOptions, s: SplitState, side: -1 | 1, t: number, calm: boolean, meta: { face: number[]; cave: number[]; mid: number[] }, found: CrystalDef, flat = 1,
): void {
  const { r } = o;
  const [mx, my] = meta.mid as Pt;
  const rank = RANK[o.crystal.rarity];
  const room = glowRoom(found.color);
  ctx.globalCompositeOperation = 'lighter';
  const blaze = calm || s.miss ? 0 : clamp(1 - (t - 0.12) / 0.45);
  const pulse = calm ? 0.8 : 0.82 + 0.18 * Math.sin(o.time * 3 + side);
  orb(ctx, mx * r, (my + 0.04) * r, r * 0.5, rgb(found.color), ((s.miss ? 0.05 : s.jackpot ? 0.4 : 0.24) * pulse + 0.5 * blaze * blaze) * room, r * 0.6 * flat);
  if (blaze > 0) orb(ctx, mx * r, my * r, r * 0.34, mixRgb(rgb(found.color2), [255, 255, 255], 0.5), 0.75 * blaze * blaze * room, r * 0.44 * flat);
  ctx.globalCompositeOperation = 'source-over';
  if (s.miss) return;
  const cave = meta.cave;
  const n = cave.length >> 1;
  // glitter: every point of the druse catches the lamp as the face swings past it, from the heart to the rim
  const wave = (t - 0.16) / 0.5;
  const sparks = calm ? 5 : 15 + rank * 3;
  for (let i = 0; i < sparks; i++) {
    const a = hash(i * 5.7 + o.seed * 0.017 + side);
    const far = 0.15 + 0.8 * hash(i * 2.9 + 4);
    const j = Math.floor(a * n) % n;
    const px = lerp(mx, cave[j * 2]!, far) * r;
    const py = lerp(my, cave[j * 2 + 1]!, far) * r;
    const first = calm || t > 20 ? 0 : clamp(1 - Math.abs(wave - far * 0.7) / 0.24);
    const later = i < 5 + rank ? clamp(Math.sin((calm ? 0 : o.time * 2.6) + i * 2.3 + side) * 2 - 0.9) * clamp((t - 0.5) * 3) : 0;
    const shine = Math.max(first, later * 0.8);
    if (shine > 0.02) glint(ctx, px, py, r * (0.06 + 0.1 * hash(i * 8.1)) * (0.45 + 0.55 * shine), i % 3 ? '#FFFFFF' : found.color2, shine);
  }
  if (calm) return;
  // a light runs round the polished agate
  const rim = meta.face;
  const m = rim.length >> 1;
  const k = ((o.time * 0.28 + (side + 1) * 0.23) % 1) * m;
  const [ia, ib] = [Math.floor(k) % m, (Math.floor(k) + 1) % m];
  const gx = lerp(rim[ia * 2]!, rim[ib * 2]!, k % 1) * r;
  const gy = lerp(rim[ia * 2 + 1]!, rim[ib * 2 + 1]!, k % 1) * r;
  ctx.globalCompositeOperation = 'lighter';
  orb(ctx, gx, gy, r * 0.15, [255, 250, 230], 0.6);
  ctx.globalCompositeOperation = 'source-over';
  glint(ctx, gx, gy, r * 0.12, '#FFFFFF', 0.9);
}

/** Broken pieces of the stone on the bench. */
function rubble(ctx: Ctx, o: GeodeDrawOptions, s: SplitState): void {
  const golden = lookOf(o).golden;
  const r = rng(o.seed ^ 0xc41b);
  const count = 11;
  const floor = o.y + o.r * (FLOOR + 0.04);
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1;
    const tx = side * (0.14 + r() * 1.25);
    const size = o.r * (0.09 + r() * 0.13) * 1.15;
    const k = clamp(s.t / (0.3 + r() * 0.18));
    const x = o.x + tx * o.r * easeOutCubic(k);
    const end = floor + (r() - 0.5) * o.r * 0.1;
    const spin = (r() - 0.5) * 0.9 + (1 - k) * 5 * side;
    // each from its own height and on its own arc, or they would hang in a row
    const y = lerp(o.y + (r() - 0.6) * o.r * 0.9, end, k * k) - Math.sin(k * Math.PI) * o.r * (0.1 + r() * 0.55);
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
  const geo = geometry(o.tier, o.seed, o.trait === 'twin');
  const { x, y, r, time } = o;
  const rarity = o.crystal.rarity;
  const rank = RANK[rarity];
  const spec = BLAZE[rank]!;
  ctx.save();
  ctx.translate(0, pz.dy);
  if (rarity === 'MYTHIC' && !s.miss && s.t > 20) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(r * 1.18, r * 1.18);
    ctx.globalAlpha *= s.a;
    mythicOrbit(ctx, time, false);
    ctx.restore();
  }
  pieces(ctx, o, s, geo);
  // the crack is still bright for a moment as the wedge begins to gape
  const last = strain && s.style !== 'lid' ? clamp(1 - s.t / 0.07) : 0;
  if (last > 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(o.look?.tilt ?? 0);
    ctx.scale(sizeOf(o) * (flipped(o) ? -1 : 1), sizeOf(o));
    ctx.globalAlpha *= last;
    withShellClip(ctx, geo, r, () => crackLine(ctx, fractureOf(o, 'halves').routes[0]!, 1, '#FFFFFF', 0.07, strain!.glow));
    ctx.restore();
  }
  ctx.save();
  applyLook(ctx, o);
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
  // a good opening leaves two clean halves; only a shattered one lies about in pieces
  if (s.miss) rubble(ctx, o, s);

  // Sparkle glints.
  const count = s.miss ? 1 : Math.round(spec.sparks * (s.t > 20 ? 1 : 0.5));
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

  // The instant of the break: a slim light in the gap, never a sheet of white over the stone.
  const flash = clamp(1 - s.t / 0.16);
  if (flash > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    orb(ctx, x, y, r * 0.25, [255, 244, 214], flash * (rank >= 2 ? 0.6 : 0.35), r * 1.1);
    ctx.restore();
  }
  if (rarity === 'MYTHIC' && !s.miss && s.t > 20) {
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
  pieces(ctx, o, splitState(o), geometry(o.tier, o.seed, o.trait === 'twin'));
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
  const geo = geometry(o.tier, o.seed, o.trait === 'twin');
  ctx.save();
  applyPose(ctx, o, p);
  const spinning = strain && styleOf(o) === 'spin' && !reducedMotion() ? spinTurn(strain.t, strain.hold) : null;
  if (spinning !== null) {
    ctx.save();
    ctx.scale(spinWide(spinning), 1);
    paintShell(ctx, l, o.r, o);
    ctx.restore();
    spinSeams(ctx, o, geo, spinning, strain!.color, Math.min(3, strain!.cracks), clamp(strain!.t / 0.06));
  } else {
    paintShell(ctx, l, o.r, o);
    gleam(ctx, o, l, geo);
    if (o.spawnAge > SPAWN_TIME * 0.6) shellLife(ctx, o, l);
    if (strain) strainCracks(ctx, o, geo);
  }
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
  lampDust(ctx, o);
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
      ...(opts?.trait ? traitArt(def.tier, opts.trait) : [])];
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
    orb(ctx, x, y, r, [216, 146, 74], 0.24 + pulse * 0.14);
    contactShadow(ctx, x, y + rr * FLOOR, rr * 0.9, 0.5);
    ctx.translate(x, y);
    const img = lockedSprite(def.tier, bucket(rr * dprOf(ctx)));
    if (img) blit(ctx, img, rr);
    orb(ctx, 0, -rr * 0.05, rr * 0.55, [255, 200, 130], 0.3);
    ctx.font = displayFont(r * 0.82);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const qy = Math.sin(time * 1.8 + tier) * r * 0.03;
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, r * 0.1);
    ctx.strokeStyle = alpha(INK, 0.85);
    ctx.strokeText('?', 0, qy);
    ctx.fillStyle = `rgba(255,236,206,${(0.76 + pulse * 0.22).toFixed(3)})`;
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
