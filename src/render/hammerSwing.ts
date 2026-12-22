/**
 * Hammer choreography: rest and idle bob, anticipation, the downswing arc, squash, recoil,
 * twirls, and the comic smear (or comet trail) that follows the head.
 */
import type { Stage } from '../shared/layout';
import { INK } from '../shared/theme';
import type { HammerVisual } from '../shared/types';
import { clamp, disc, easeInCubic, easeInOut, easeOutBack, easeOutCubic, lerp, poly, sparkle, TAU, type Ctx } from './fxMath';

export interface Grip {
  x: number;
  y: number;
  angle: number;
}

export interface SwingKeys {
  rest: Grip;
  back: Grip;
  hit: Grip;
  recoil: Grip;
  length: number;
}

const HEAD = 0.8; // head centre distance along the handle, as a share of length
const HIT_ANGLE = -1.29;
const BACK_ANGLE = 0.64;
/** The hammer is drawn smaller while it waits, so it stays off the geode. */
const REST_SCALE = 0.6;
/** Share of the swing spent winding up. */
export const ANTICIPATION = 0.5;
export const SMEAR_TIME = 0.2;
export const COMET_TIME = 0.34;
export const RECOIL_TIME = 0.62;

/** Key poses for the current stage and hammer (faceShare = striking-face offset / length). */
export function swingKeys(stage: Stage, faceShare: number, width: number): SwingKeys {
  const L = stage.hammer.length;
  const { pivot, impact } = stage.hammer;
  const { geode, bar } = stage;

  // Resting upright to the right of the geode: low enough that the head stays under the side
  // buttons and beside the widest part of the rock, and clear of the timing bar.
  const restY = Math.min(geode.y + geode.r * 1.02, bar.y - 4 - L * 0.06);
  // The whole head must be on screen: on narrow stages it leans, then slides, towards the geode.
  const R = L * REST_SCALE;
  const headX = Math.min(pivot.x + L * 0.14, width - 5 - Math.max(faceShare + 0.02, 0.48) * R);
  const angle = clamp(Math.asin(clamp((headX - pivot.x) / (R * HEAD), -1, 1)), -0.15, 0.06);
  const rest: Grip = { x: headX - Math.sin(angle) * R * HEAD, y: restY - (L - R) * HEAD * 0.6, angle };

  // Grip position that puts the striking face exactly on the impact point.
  const c = Math.cos(HIT_ANGLE);
  const s = Math.sin(HIT_ANGLE);
  const fx = -faceShare * L;
  const fy = -HEAD * L;
  const hit: Grip = { x: impact.x - (fx * c - fy * s), y: impact.y - (fx * s + fy * c), angle: HIT_ANGLE };

  // the wind-up tips the head right, so pull the grip in far enough to keep it on screen
  const backX = Math.min(rest.x - L * 0.24, width - 4 - L * 0.5 - Math.sin(BACK_ANGLE) * L * HEAD);
  const back: Grip = { x: backX, y: rest.y - L * 0.27, angle: BACK_ANGLE };
  const recoil: Grip = { x: hit.x + L * 0.09, y: hit.y - L * 0.11, angle: HIT_ANGLE + 0.74 };
  return { rest, back, hit, recoil, length: L };
}

/** Drawn length for a pose: small at rest, full size from the top of the wind-up onwards. */
export function poseLength(keys: SwingKeys, pose: Grip): number {
  const dist = (a: Grip, b: Grip): number =>
    Math.hypot(a.x - b.x, a.y - b.y) + Math.abs(a.angle - b.angle) * keys.length * 0.5;
  const away = clamp(dist(pose, keys.rest) / Math.max(1, dist(keys.back, keys.rest)), 0, 1);
  return keys.length * lerp(REST_SCALE, 1, away);
}

const mix = (a: Grip, b: Grip, t: number): Grip => ({
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
  angle: lerp(a.angle, b.angle, t),
});

/** Downswing pose for k in 0..1 (back -> hit), with the grip arcing slightly upward. */
function downswing(keys: SwingKeys, k: number): Grip {
  const g = mix(keys.back, keys.hit, k);
  g.y -= Math.sin(k * Math.PI) * keys.length * 0.1;
  return g;
}

export interface Posed extends Grip {
  squash: number;
  /** Length of the haft, stretched by speed (1 = true size). */
  stretch: number;
  /** 0..1 white heat on the head, at the instant of contact. */
  flash: number;
}

/** Wind up past the top, hang for a beat, then fall faster and faster. */
export function swingPose(keys: SwingKeys, from: Grip, t: number): Posed {
  if (t < ANTICIPATION) {
    const u = clamp(t / (ANTICIPATION * 0.86), 0, 1);
    const k = easeOutBack(u, 1.5);
    const dip = Math.sin(u * Math.PI) * keys.length * 0.05; // the grip sinks as the head is hauled back
    const g = mix(from, keys.back, k);
    g.y += dip;
    return { ...g, squash: 1 - 0.12 * Math.sin(u * Math.PI), stretch: 1 + 0.04 * u, flash: 0 };
  }
  const k = easeInCubic((t - ANTICIPATION) / (1 - ANTICIPATION));
  return {
    ...downswing(keys, k),
    squash: 1 + 0.34 * k,
    stretch: 1.04 + 0.13 * Math.sin(k * Math.PI * 0.8),
    flash: 0,
  };
}

/** Pose after the impact: bite and shudder, spring up hard, settle back to rest. */
export function recoilPose(keys: SwingKeys, age: number): Posed {
  const HOLD = 0.09;
  const UP = 0.27;
  const q = Math.max(0, age - HOLD);
  const squash = age < HOLD ? 0.58 : 1 - 0.42 * Math.exp(-q * 10) * Math.cos(q * 24);
  const flash = clamp(1 - age / 0.11, 0, 1);
  if (age < HOLD) {
    const shudder = Math.sin(age * 190) * 0.028 * (1 - age / HOLD);
    return {
      ...keys.hit, angle: keys.hit.angle - 0.04 + shudder, squash,
      stretch: 0.94, flash,
    };
  }
  if (age < UP) {
    const k = easeOutCubic((age - HOLD) / (UP - HOLD));
    return { ...mix(keys.hit, keys.recoil, k), squash, stretch: lerp(0.94, 1.05, k), flash };
  }
  const k = clamp((age - UP) / (RECOIL_TIME - UP), 0, 1);
  const pos = easeInOut(k);
  return {
    x: lerp(keys.recoil.x, keys.rest.x, pos),
    y: lerp(keys.recoil.y, keys.rest.y, pos),
    angle: lerp(keys.recoil.angle, keys.rest.angle, easeOutBack(k, 1.5)),
    squash,
    stretch: lerp(1.05, 1, pos),
    flash,
  };
}

/** Twirl about the hammer's middle, drifting up and inward so it stays on screen. p is 0..1. */
export function twirl(keys: SwingKeys, base: Posed, p: number, turns: number): Posed {
  const L = keys.length;
  const mid = L * 0.5;
  const lift = Math.sin(p * Math.PI);
  const cx = base.x + Math.sin(base.angle) * mid - lift * L * 0.46;
  const cy = base.y - Math.cos(base.angle) * mid - lift * L * 0.24;
  const angle = base.angle - easeInOut(p) * turns * TAU;
  return {
    x: cx - Math.sin(angle) * mid, y: cy + Math.cos(angle) * mid, angle, squash: 1 + lift * 0.08, stretch: 1, flash: 0,
  };
}

/** Position of the head centre for a pose. */
export function headPoint(g: Grip, length: number, reach = HEAD): { x: number; y: number } {
  return { x: g.x + Math.sin(g.angle) * length * reach, y: g.y - Math.cos(g.angle) * length * reach };
}

type Trail = readonly [string, string, string];
type SparkKind = 'glint' | 'ember' | 'bolt' | 'shard' | 'clover' | 'star' | 'chip';

/** Each hammer leaves its own trail: colours (outer to core), ornament and ornament colour. */
const TRAILS: Record<HammerVisual, { rgb: Trail; kind: SparkKind; color: string }> = {
  wood: { rgb: ['190,120,50', '240,190,110', '255,246,220'], kind: 'chip', color: '#F0BE78' },
  iron: { rgb: ['70,120,190', '150,200,245', '245,252,255'], kind: 'glint', color: '#E6F4FF' },
  brass: { rgb: ['190,110,20', '255,196,80', '255,246,205'], kind: 'ember', color: '#FFC54A' },
  gold: { rgb: ['230,130,0', '255,205,40', '255,252,210'], kind: 'glint', color: '#FFF0A0' },
  plasma: { rgb: ['150,70,255', '60,220,255', '240,255,255'], kind: 'bolt', color: '#7CF6FF' },
  magnet: { rgb: ['30,80,220', '70,180,255', '235,250,255'], kind: 'bolt', color: '#6FD6FF' },
  guard: { rgb: ['0,150,110', '70,240,170', '235,255,245'], kind: 'shard', color: '#8CFFC8' },
  fever: { rgb: ['190,20,0', '255,110,10', '255,236,140'], kind: 'ember', color: '#FF8A1F' },
  prism: { rgb: ['230,40,140', '150,130,255', '255,235,250'], kind: 'shard', color: '#FF9AD6' },
  lucky: { rgb: ['110,40,220', '80,230,140', '255,245,190'], kind: 'clover', color: '#5CF09A' },
  cosmic: { rgb: ['120,50,255', '40,210,255', '255,250,215'], kind: 'star', color: '#C9F6FF' },
  drill: { rgb: ['150,60,0', '255,150,20', '255,240,190'], kind: 'chip', color: '#FFC24A' },
  ember: { rgb: ['120,0,20', '255,70,0', '255,210,90'], kind: 'ember', color: '#FF6A1A' },
  starfall: { rgb: ['60,60,200', '150,200,255', '255,250,225'], kind: 'star', color: '#FFF3B0' },
};

let trailVisual: HammerVisual = 'wood';
/** Called by drawHammer so the trail matches the hammer on screen. */
export function setTrailVisual(visual: HammerVisual): void {
  trailVisual = visual;
}

function ornament(ctx: Ctx, kind: SparkKind, x: number, y: number, r: number, color: string, seed: number): void {
  if (kind === 'glint') sparkle(ctx, x, y, r, color, seed);
  else if (kind === 'star') sparkle(ctx, x, y, r * 1.35, color, seed * 0.5);
  else if (kind === 'ember') {
    disc(ctx, x, y, r * 0.62, color);
    disc(ctx, x, y, r * 0.3, '#FFF3B0');
  } else if (kind === 'clover') {
    for (let i = 0; i < 4; i++) {
      const a = seed + (i * TAU) / 4;
      disc(ctx, x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.45, r * 0.42, color);
    }
  } else if (kind === 'bolt') {
    ctx.beginPath();
    ctx.moveTo(x - r, y - r);
    ctx.lineTo(x + r * 0.25, y - r * 0.15);
    ctx.lineTo(x - r * 0.25, y + r * 0.15);
    ctx.lineTo(x + r, y + r);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.stroke();
  } else {
    ctx.fillStyle = color;
    ctx.beginPath();
    poly(ctx, [
      x + Math.cos(seed) * r, y + Math.sin(seed) * r,
      x + Math.cos(seed + 2.3) * r * 0.55, y + Math.sin(seed + 2.3) * r * 0.55,
      x + Math.cos(seed + 3.9) * r * 0.75, y + Math.sin(seed + 3.9) * r * 0.75,
    ]);
    ctx.fill();
  }
}

/**
 * Comic smear behind the downswing, covering k0..k1 of the arc, in the hammer's own colours.
 * comet draws the long trail of the Cosmic Breaker; gold marks a hot streak.
 */
export function drawSmear(
  ctx: Ctx, keys: SwingKeys, k0: number, k1: number, alpha: number, style: 'white' | 'gold' | 'comet', time: number,
  visual: HammerVisual = trailVisual,
): void {
  if (alpha <= 0.02 || k1 - k0 < 0.03) return;
  const L = keys.length;
  const N = 12;
  ctx.save();
  ctx.globalAlpha = alpha;

  /** One crescent of the smear: thin at the tail, `width` thick at the head. */
  const crescent = (width: number, rgb: string): void => {
    const outer: Array<{ x: number; y: number }> = [];
    const inner: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const g = downswing(keys, lerp(k0, k1, u));
      outer.push(headPoint(g, L, HEAD + width * 0.75 * u));
      inner.push(headPoint(g, L, HEAD + width * 0.75 * u - width * 1.5 * u));
    }
    const tail = outer[0]!;
    const tip = outer[N]!;
    const g = ctx.createLinearGradient(tail.x, tail.y, tip.x, tip.y);
    g.addColorStop(0, `rgba(${rgb},0)`);
    g.addColorStop(0.4, `rgba(${rgb},0.85)`);
    g.addColorStop(1, `rgba(${rgb},1)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(tail.x, tail.y);
    for (let i = 1; i <= N; i++) ctx.lineTo(outer[i]!.x, outer[i]!.y);
    for (let i = N; i >= 0; i--) ctx.lineTo(inner[i]!.x, inner[i]!.y);
    ctx.closePath();
    ctx.fill();
  };

  const look = TRAILS[visual] ?? TRAILS.wood;
  const rgb: Trail = style === 'gold' ? ['255,150,0', '255,205,40', '255,248,190'] : look.rgb;
  const wide = style === 'comet' || visual === 'starfall' || visual === 'ember' ? 0.72 : style === 'gold' ? 0.58 : 0.54;
  crescent(wide, rgb[0]);
  crescent(wide * 0.68, rgb[1]);
  crescent(wide * 0.32, rgb[2]);
  // a white-hot leading edge along the outside of the arc
  ctx.beginPath();
  for (let i = 3; i <= N; i++) {
    const u = i / N;
    const pt = headPoint(downswing(keys, lerp(k0, k1, u)), L, HEAD + wide * 0.75 * u);
    if (i === 3) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  }
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();

  // speed lines
  ctx.lineCap = 'round';
  for (const [reach, w] of [[HEAD + 0.3, 3], [HEAD - 0.28, 2.2]] as const) {
    ctx.beginPath();
    for (let i = 2; i <= N - 1; i++) {
      const pt = headPoint(downswing(keys, lerp(k0, k1, i / N)), L, reach);
      if (i === 2) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = w + 2;
    ctx.globalAlpha = alpha * 0.3;
    ctx.stroke();
    ctx.strokeStyle = `rgb(${rgb[2]})`;
    ctx.lineWidth = w;
    ctx.globalAlpha = alpha * 0.9;
    ctx.stroke();
  }

  ctx.globalAlpha = alpha;
  for (let i = 3; i <= N; i++) {
    const pt = headPoint(downswing(keys, lerp(k0, k1, i / N)), L, HEAD + Math.sin(i * 7 + time * 20) * 0.26);
    ornament(ctx, look.kind, pt.x, pt.y, 2.5 + i * 0.55, style === 'gold' ? '#FFF7C0' : look.color, time * 6 + i);
  }
  if (visual === 'drill') {
    // the bit leaves a corkscrew behind it
    ctx.beginPath();
    for (let i = 0; i <= N * 3; i++) {
      const u = i / (N * 3);
      const pt = headPoint(downswing(keys, lerp(k0, k1, u)), L, HEAD + Math.sin(i * 1.4 - time * 40) * 0.2 * u);
      if (i) ctx.lineTo(pt.x, pt.y);
      else ctx.moveTo(pt.x, pt.y);
    }
    ctx.strokeStyle = '#FFF4DC';
    ctx.lineWidth = 2;
    ctx.stroke();
  } else if (visual === 'ember' || visual === 'starfall') {
    // cinders, or small stars, shaken loose behind the arc
    for (let i = 1; i <= N; i += 2) {
      const pt = headPoint(downswing(keys, lerp(k0, k1, i / N)), L, HEAD + 0.34);
      const fall = (1 - i / N) * L * 0.34;
      if (visual === 'ember') disc(ctx, pt.x, pt.y - fall * 0.6, 2 + i * 0.2, i % 4 === 1 ? '#FFD040' : '#FF5A14');
      else sparkle(ctx, pt.x + fall * 0.3, pt.y + fall, 3 + i * 0.5, i % 4 === 1 ? '#FFF3B0' : '#BFD8FF', time * 4 + i);
    }
  }
  ctx.restore();
}
