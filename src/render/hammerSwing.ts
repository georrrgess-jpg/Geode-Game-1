/**
 * Hammer choreography: rest and idle bob, anticipation, the downswing arc, squash, recoil,
 * twirls, and the comic smear (or comet trail) that follows the head.
 */
import type { Stage } from '../shared/layout';
import { INK } from '../shared/theme';
import { clamp, easeInCubic, easeInOut, easeOutBack, easeOutCubic, lerp, sparkle, TAU, type Ctx } from './fxMath';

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
const ANTICIPATION = 0.36;
export const SMEAR_TIME = 0.17;
export const COMET_TIME = 0.3;
export const RECOIL_TIME = 0.62;

/** Key poses for the current stage and hammer (faceShare = striking-face offset / length). */
export function swingKeys(stage: Stage, faceShare: number, width: number): SwingKeys {
  const L = stage.hammer.length;
  const { pivot, impact } = stage.hammer;
  const { geode, lamp, bar } = stage;

  // Resting upright to the right of the geode, below the lamp and above the timing bar.
  const restY = Math.min(
    Math.max(geode.y + geode.r * 0.12, lamp.y + lamp.r * 0.6 + L * 1.02),
    bar.y - 10 - L * 0.12,
  );
  // The whole head must be on screen: on narrow stages it leans, then slides, towards the geode.
  const headX = Math.min(pivot.x + L * 0.04, width - 5 - (faceShare + 0.05) * L);
  const angle = clamp(Math.asin(clamp((headX - pivot.x) / (L * HEAD), -1, 1)), -0.15, 0.06);
  const rest: Grip = { x: headX - Math.sin(angle) * L * HEAD, y: restY, angle };

  // Grip position that puts the striking face exactly on the impact point.
  const c = Math.cos(HIT_ANGLE);
  const s = Math.sin(HIT_ANGLE);
  const fx = -faceShare * L;
  const fy = -HEAD * L;
  const hit: Grip = { x: impact.x - (fx * c - fy * s), y: impact.y - (fx * s + fy * c), angle: HIT_ANGLE };

  const back: Grip = { x: rest.x - L * 0.2, y: rest.y - L * 0.16, angle: 0.46 };
  const recoil: Grip = { x: hit.x + L * 0.04, y: hit.y - L * 0.03, angle: HIT_ANGLE + 0.55 };
  return { rest, back, hit, recoil, length: L };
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
}

export function swingPose(keys: SwingKeys, from: Grip, t: number): Posed {
  if (t < ANTICIPATION) {
    const k = easeOutCubic(t / ANTICIPATION);
    return { ...mix(from, keys.back, k), squash: 1 };
  }
  const k = easeInCubic((t - ANTICIPATION) / (1 - ANTICIPATION));
  return { ...downswing(keys, k), squash: 1 + 0.24 * k };
}

/** Pose after the impact: hold and squash, bounce up, settle back to rest. */
export function recoilPose(keys: SwingKeys, age: number): Posed {
  const HOLD = 0.075;
  const UP = 0.25;
  const q = Math.max(0, age - HOLD);
  const squash = age < HOLD ? 0.66 : 1 - 0.34 * Math.exp(-q * 11) * Math.cos(q * 26);
  if (age < HOLD) return { ...keys.hit, squash };
  if (age < UP) return { ...mix(keys.hit, keys.recoil, easeOutCubic((age - HOLD) / (UP - HOLD))), squash };
  const k = clamp((age - UP) / (RECOIL_TIME - UP), 0, 1);
  const pos = easeInOut(k);
  return {
    x: lerp(keys.recoil.x, keys.rest.x, pos),
    y: lerp(keys.recoil.y, keys.rest.y, pos),
    angle: lerp(keys.recoil.angle, keys.rest.angle, easeOutBack(k, 1.1)),
    squash,
  };
}

/** Twirl about the hammer's middle, drifting up and inward so it stays on screen. p is 0..1. */
export function twirl(keys: SwingKeys, base: Posed, p: number, turns: number): Posed {
  const L = keys.length;
  const mid = L * 0.5;
  const lift = Math.sin(p * Math.PI);
  const cx = base.x + Math.sin(base.angle) * mid - lift * L * 0.46;
  const cy = base.y - Math.cos(base.angle) * mid - lift * L * 0.46;
  const angle = base.angle - easeInOut(p) * turns * TAU;
  return { x: cx - Math.sin(angle) * mid, y: cy + Math.cos(angle) * mid, angle, squash: 1 + lift * 0.08 };
}

/** Position of the head centre for a pose. */
export function headPoint(g: Grip, length: number, reach = HEAD): { x: number; y: number } {
  return { x: g.x + Math.sin(g.angle) * length * reach, y: g.y - Math.cos(g.angle) * length * reach };
}

/**
 * Comic smear behind the downswing, covering k0..k1 of the arc. comet draws the golden
 * trail of the Cosmic Breaker; electric tints it gold for a hot streak.
 */
export function drawSmear(
  ctx: Ctx, keys: SwingKeys, k0: number, k1: number, alpha: number, style: 'white' | 'gold' | 'comet', time: number,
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

  if (style === 'comet') {
    crescent(0.56, '255,98,12');
    crescent(0.38, '255,190,24');
    crescent(0.18, '255,250,205');
  } else if (style === 'gold') {
    crescent(0.38, '255,170,10');
    crescent(0.2, '255,240,130');
  } else {
    crescent(0.32, '255,255,255');
  }

  // speed lines
  ctx.lineCap = 'round';
  for (const [reach, w] of [[HEAD + 0.3, 3], [HEAD - 0.28, 2.2]] as const) {
    ctx.beginPath();
    for (let i = 2; i <= N - 1; i++) {
      const pt = headPoint(downswing(keys, lerp(k0, k1, i / N)), L, reach);
      if (i === 2) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.strokeStyle = style === 'white' ? INK : '#B86A00';
    ctx.lineWidth = w + 2;
    ctx.globalAlpha = alpha * 0.35;
    ctx.stroke();
    ctx.strokeStyle = style === 'white' ? '#FFFFFF' : '#FFE680';
    ctx.lineWidth = w;
    ctx.globalAlpha = alpha * 0.9;
    ctx.stroke();
  }

  if (style !== 'white') {
    ctx.globalAlpha = alpha;
    for (let i = 3; i <= N; i += 2) {
      const pt = headPoint(downswing(keys, lerp(k0, k1, i / N)), L, HEAD + Math.sin(i * 7 + time * 20) * 0.22);
      sparkle(ctx, pt.x, pt.y, 4 + i * 0.6, style === 'comet' ? '#FFF2A8' : '#FFF7C0', time * 6 + i);
    }
  }
  ctx.restore();
}
