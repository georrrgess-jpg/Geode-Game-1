/**
 * Hammer choreography: rest and idle bob, anticipation, the downswing arc, squash, recoil,
 * twirls, and the comic smear (or comet trail) that follows the head.
 */
import { KEY_TAIL, SIDE_WIDTH, type Stage } from '../shared/layout';
import type { HammerVisual } from '../shared/types';
import { skinById } from '../vault/catalog';
import { wornSkin } from '../vault/skinArt';
import { SKIN_META } from '../vault/skinMeta';
import { skinModule } from '../vault/skins';
import type { SkinMeta } from '../vault/skins/_kit';
import { clamp, disc, easeInCubic, easeInOut, easeOutBack, easeOutCubic, lerp, poly, sparkle, TAU, type Ctx } from './fxMath';

export interface Grip {
  x: number;
  y: number;
  angle: number;
  /** The length this pose is drawn at, where that is not the swing's own. */
  length?: number;
}

export interface SwingKeys {
  rest: Grip;
  back: Grip;
  hit: Grip;
  recoil: Grip;
  /** Drawn length while it swings. */
  length: number;
  /** Drawn length while it waits: smaller, so it stays off the rock and the buttons. */
  restLength: number;
}

const HEAD = 0.8; // head centre distance along the handle, as a share of length
/** The blow comes down from the upper right, square onto the shoulder of the rock. */
const HIT_ANGLE = -1.1;
const BACK_ANGLE = 0.6;
/** At rest the head leans away from the rock. */
const REST_ANGLE = 0.11;
const REST_SCALE = 0.7;
/** A skin waits larger than a plain hammer: it is worn to be seen, even if its rim passes before the rock. */
const SKIN_REST = 1.25;
/** Drawn size at the top of the bounce, next to the size of the blow. */
const RECOIL_SCALE = 0.86;
/** Half the length and half the thickness of a head, as shares of the hammer's length. */
const HALF_LONG = 0.5;
const HALF_DEEP = 0.28;
/** How far the pommel reaches below the grip. */
const POMMEL = 0.27;
/** A blow is this much longer than what fits whole under the header: smaller, it would lose its weight. */
const TIPS = 1.15;
/** How far the grip sinks midway through the downswing. */
const DIP = 0.062;
/** Held at the top, the head is pulled a little further back, like a spring. */
const COIL = 0.08;
/** What hangs over the hammer in the right corner (streak pill, vault, its key count) ends this far below the stage's top. */
export const STREAK_FOOT = 129;
const cornerFoot = (stage: Stage): number => stage.side.vault.y + stage.side.vault.h + KEY_TAIL - stage.y;
/** Share of the swing spent winding up. */
export const ANTICIPATION = 0.5;
export const SMEAR_TIME = 0.2;
export const COMET_TIME = 0.34;
export const RECOIL_TIME = 0.62;
/** Going back to rest: the head is down by the first share of the way, and starts to the right at the second. */
const DOWN = 0.65;
const ASIDE = 0.2;

/** How big a skin is next to a plain hammer, in shares of the hammer's length. */
interface Bulk {
  /** From the striking face to the far end of the head. */
  long: number;
  /** The room it wants while it waits: whole width, and from the head's centre to the right. */
  wide: number;
  right: number;
  /** How far crests and crowns stand up from the head's centre. */
  high: number;
  /** How much of the room beside the rock it takes while it waits. */
  share: number;
}
const PLAIN: Bulk = { long: 0.96, wide: 0.88, right: 0.5, high: 0.3, share: 1 };
/** The finer skins are drawn bigger (skinArt.ts, STAGE_SIZE). */
const SIZE = { COMMON: 1, RARE: 1, EPIC: 1.02, LEGENDARY: 1.07, CELESTIAL: 1.12, PRIMORDIAL: 1.25 };
const SHARE = { COMMON: 0.9, RARE: 0.93, EPIC: 0.96, LEGENDARY: 1, CELESTIAL: 1, PRIMORDIAL: 1 };

function bulkOf(id: string | null, meta: SkinMeta | undefined = id ? SKIN_META[id] : undefined): Bulk {
  if (!id || !meta) return PLAIN;
  const rarity = skinById(id)?.rarity ?? 'COMMON';
  const finest = rarity === 'PRIMORDIAL';
  const size = SIZE[rarity] / 100;
  const box = meta.parts.head ?? meta.parts.body;
  const [left, width] = box ? [box[0], box[2]] : [-50, 100];
  const side = meta.view[2]; // wings, fish and planets reach past the head
  return {
    long: Math.max(width, side * 0.56) * size, // wing tips may pass under the header
    // a Primordial is seen to be the biggest at rest: its splinters and claw tips may pass over the rock's edge
    wide: (finest ? side * 0.62 : Math.max(width, side * 0.76)) * size,
    right: Math.max(left + width, side * 0.4) * size,
    high: (side / 2 - meta.view[1] - HEAD * 100) * size,
    share: SHARE[rarity],
  };
}

interface Tuned extends SwingKeys {
  stage: Stage;
  faceShare: number;
  width: number;
  skin: string | null;
}

/** Key poses for the current stage and hammer (faceShare = striking-face offset / length). */
export function swingKeys(stage: Stage, faceShare: number, width: number): SwingKeys {
  const none: Grip = { x: 0, y: 0, angle: 0 };
  const keys: Tuned = {
    rest: { ...none }, back: { ...none }, hit: { ...none }, recoil: { ...none }, length: 0, restLength: 0,
    stage, faceShare, width, skin: null,
  };
  tune(keys, wornSkin());
  return keys;
}

const headAt = (g: Grip, x: number, y: number, angle: number, length: number): void => {
  g.x = x - Math.sin(angle) * length * HEAD;
  g.y = y + Math.cos(angle) * length * HEAD;
  g.angle = angle;
};

/** Fit the poses to the stage and to the skin in hand. */
function tune(keys: Tuned, skin: string | null): void {
  keys.skin = skin;
  const { stage, faceShare, width } = keys;
  const { geode, bar } = stage;
  const { pivot, impact } = stage.hammer;
  const full = stage.hammer.length;
  const bulk = bulkOf(skin);

  // (a few old skins swing as if they were a plain hammer; the room they need is measured by what they are)
  const held = bulkOf(skin, skin ? skinModule(skin)?.meta : undefined);

  // A long head comes down almost upright and a tall crest stands up beside it, so both may only be as long as the
  // stage is high above the point of impact: the skin must be seen when it lands. Tips may pass under the header.
  const s = Math.sin(HIT_ANGLE);
  const c = Math.cos(HIT_ANGLE);
  const rise = -s * 0.88 * held.long + c * Math.max(0, held.high - 0.1);
  const L = (keys.length = full * clamp((TIPS * (impact.y - stage.y - 4)) / (rise * full), 0.62, 1));

  // Waiting upright between the rock and the edge of the screen, its foot just over the meter.
  const gap = width - 6 - (geode.x + geode.r * 0.96);
  const foot = Math.min(geode.y + geode.r * 1.18, bar.y - bar.h * 0.25 - 2);
  let R = full * clamp(gap / (held.wide * full), 0.34, REST_SCALE) * (skin ? SKIN_REST : 1);
  // a low stage: no crest goes under the header
  if (skin) R = Math.min(R, (foot - stage.y - 4) / (HEAD + held.high + POMMEL));
  if (pivot.x + held.right * R > width - SIDE_WIDTH) {
    // the vault hangs over it here: a tall crown has to fit in below
    R = Math.min(R, Math.max(full * 0.34, (foot - stage.y - cornerFoot(stage)) / (HEAD + held.high + POMMEL)));
  }
  // every skin has the same room; the simpler ones leave a little of it free, so size climbs with rarity
  R *= bulk.share;
  keys.restLength = R;
  const headX = Math.min(pivot.x + full * 0.14, width - 6 - Math.max(held.right, faceShare + 0.02) * R);
  const gripY = foot - POMMEL * R;
  headAt(keys.rest, headX, gripY - Math.cos(REST_ANGLE) * R * HEAD, REST_ANGLE, R);
  keys.rest.length = R;

  // Grip position that puts the striking face exactly on the impact point.
  const fx = -faceShare * L;
  const fy = -HEAD * L;
  keys.hit.x = impact.x - (fx * c - fy * s);
  keys.hit.y = impact.y - (fx * s + fy * c);
  keys.hit.angle = HIT_ANGLE;

  // Hauled back over the shoulder of the rock: whole on screen, and under the corner button.
  const reachX = (HALF_LONG * Math.cos(BACK_ANGLE) + HALF_DEEP * Math.sin(BACK_ANGLE)) * L;
  const crest = Math.sin(BACK_ANGLE) * bulk.high * L;
  const backX = Math.min(headX, width - 5 - reachX, width - SIDE_WIDTH - crest);
  let backY = geode.y - geode.r * 0.45;
  if (backX + reachX > width - SIDE_WIDTH) backY = Math.max(backY, stage.y + cornerFoot(stage) + L * HALF_DEEP * 0.95);
  headAt(keys.back, backX, backY, BACK_ANGLE, L);

  // Knocked back off the rock and already easing off in size, so it stays beside the corner buttons.
  const Q = L * RECOIL_SCALE;
  headAt(
    keys.recoil, Math.min(impact.x + L * 0.26, width - SIDE_WIDTH - Q * 0.44),
    Math.max(impact.y - L * 0.2, stage.y + L * 0.44), HIT_ANGLE + 0.66, Q,
  );
  keys.recoil.length = Q;
}

/** Drawn length for a pose: small at rest, growing through the wind-up, full size all through the blow. */
export function poseLength(keys: SwingKeys, pose: Grip): number {
  // asked for every frame: the moment to notice that another skin was put on
  const own = keys as Tuned;
  if (own.skin !== wornSkin()) tune(own, wornSkin());
  if (pose.length !== undefined) return pose.length;
  const dist = (a: Grip, b: Grip): number =>
    Math.hypot(a.x - b.x, a.y - b.y) + Math.abs(a.angle - b.angle) * keys.length * 0.5;
  const away = clamp(dist(pose, keys.rest) / Math.max(1, dist(keys.back, keys.rest)), 0, 1);
  return lerp(keys.restLength, keys.length, away);
}

const mix = (a: Grip, b: Grip, t: number): Grip => ({
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
  angle: lerp(a.angle, b.angle, t),
});

/**
 * Downswing pose for k in 0..1 (back -> hit). The grip sinks midway, so the head whips over inside the
 * picture, and what is left of the coil springs out of it at once.
 */
function downswing(keys: SwingKeys, k: number): Grip {
  const g = mix(keys.back, keys.hit, k);
  const left = (1 - k) ** 5;
  g.y += (Math.sin(k * Math.PI) * DIP + left * 0.02) * keys.length;
  g.angle += left * COIL;
  return g;
}

export interface Posed extends Grip {
  squash: number;
  /** Length of the haft, stretched by speed (1 = true size). */
  stretch: number;
  /** 0..1 white heat on the head, at the instant of contact. */
  flash: number;
  /** 0..1 star on the head at the top of the wind-up. */
  gleam?: number;
}

/** Haul back past the top, coil for a beat while the head gleams, then fall faster and faster. */
export function swingPose(keys: SwingKeys, from: Grip, t: number): Posed {
  if (t < ANTICIPATION) {
    const w = t / ANTICIPATION;
    const u = clamp(w / 0.76, 0, 1);
    const k = easeOutBack(u, 1.8);
    const coil = easeInOut(clamp((w - 0.5) / 0.5, 0, 1));
    const mid = Math.sin(u * Math.PI);
    // caught in the middle of a twirl, it takes the short way round, from the size it has
    const near = Math.round((keys.back.angle - from.angle) / TAU) * TAU;
    const g = mix({ x: from.x, y: from.y, angle: from.angle + near }, keys.back, k);
    if (from.length !== undefined) g.length = lerp(from.length, keys.length, clamp(k, 0, 1));
    g.y += (mid * 0.06 + coil * 0.02) * keys.length; // the grip sinks as the head is hauled back
    g.angle += coil * COIL;
    return {
      ...g, squash: 1 - 0.14 * mid - 0.12 * coil, stretch: 1 + 0.05 * u - 0.06 * coil, flash: 0,
      gleam: clamp((w - 0.42) * 2.2, 0, 1),
    };
  }
  const v = (t - ANTICIPATION) / (1 - ANTICIPATION);
  const k = easeInCubic(v);
  return {
    ...downswing(keys, k),
    length: keys.length,
    squash: lerp(0.88, 1.38, k),
    stretch: 0.99 + 0.05 * k + 0.16 * Math.sin(k * Math.PI * 0.8),
    flash: 0,
    gleam: clamp(1.1 - v * 1.7, 0, 1),
  };
}

/** Pose after the impact: bite and shudder, spring up hard, settle back to rest. */
export function recoilPose(keys: SwingKeys, age: number): Posed {
  const HOLD = 0.09;
  const UP = 0.27;
  const q = Math.max(0, age - HOLD);
  const squash = age < HOLD ? 0.56 : 1 - 0.44 * Math.exp(-q * 8.5) * Math.cos(q * 25);
  // a glow, not a white-out: the hit-stop holds this very frame, and the skin should be seen in it
  const flash = 0.5 * clamp(1 - age / 0.11, 0, 1);
  if (age < HOLD) {
    const shudder = Math.sin(age * 190) * 0.03 * (1 - age / HOLD);
    // its own weight drives the head on into the stone before it stops
    const bite = keys.length * 0.05 * Math.exp(-age * 24);
    return {
      x: keys.hit.x - Math.cos(HIT_ANGLE) * bite, y: keys.hit.y - Math.sin(HIT_ANGLE) * bite,
      length: keys.length, angle: keys.hit.angle - 0.05 + shudder, squash, stretch: 0.92, flash,
    };
  }
  const high = keys.recoil.length ?? keys.length;
  if (age < UP) {
    const u = (age - HOLD) / (UP - HOLD);
    const k = easeOutBack(u, 0.9);
    const length = lerp(keys.length, high, easeOutCubic(u));
    return { ...mix(keys.hit, keys.recoil, k), length, squash, stretch: lerp(0.92, 1.05, k), flash };
  }
  // The buttons hang in the corner it goes back to, so the head comes down small first and then
  // slips aside below them.
  const k = clamp((age - UP) / (RECOIL_TIME - UP), 0, 1);
  const down = easeInOut(Math.min(1, k / DOWN));
  const aside = easeInOut(clamp((k - ASIDE) / (1 - ASIDE), 0, 1));
  const length = lerp(high, keys.restLength, down);
  // it swings past upright and back again, less each time
  const spring = 1 - Math.exp(-5.2 * k) * (Math.cos(8.8 * k) + 0.3 * Math.sin(8.8 * k));
  const angle = lerp(keys.recoil.angle, keys.rest.angle, spring);
  const from = headPoint(keys.recoil, high);
  const to = headPoint(keys.rest, keys.restLength);
  const x = lerp(from.x, to.x, aside);
  const land = Math.sin(clamp((k - 0.6) / 0.4, 0, 1) * TAU) * (1 - k) * keys.restLength * 0.09;
  const y = lerp(from.y, to.y, down) + land;
  return {
    x: x - Math.sin(angle) * length * HEAD,
    y: y + Math.cos(angle) * length * HEAD,
    angle, length, squash,
    stretch: lerp(1.05, 1, k),
    flash,
  };
}

/**
 * Twirl about the hammer's middle, drifting up and inward. It starts and ends at the size and place of the pose
 * under it, and grows only as far as the whole circle it turns in stays on the stage. p is 0..1.
 */
export function twirl(keys: SwingKeys, base: Posed, p: number, turns: number): Posed {
  if (!turns) return base; // reduced motion
  const small = poseLength(keys, base);
  const { stage, width, skin } = keys as Tuned;
  const bulk = bulkOf(skin);
  // from the middle of the haft to the farthest it reaches: pommel, crest or the end of the head
  const reach = Math.max(0.5 + POMMEL, HEAD - 0.5 + bulk.high, Math.hypot(HEAD - 0.5 + HALF_DEEP, bulk.long / 2));
  const top = stage.y + 4;
  const foot = stage.bar.y;
  const big = Math.max(small, Math.min(keys.length, (foot - top) / (2 * reach)));
  const R = reach * big;
  const lift = Math.sin(p * Math.PI);
  const cx = base.x + Math.sin(base.angle) * small * 0.5;
  const cy = base.y - Math.cos(base.angle) * small * 0.5;
  const x = lerp(cx, Math.min(cx - big * 0.46, width - 5 - R), lift);
  const y = lerp(cy, Math.max(top + R, Math.min(cy - big * 0.24, foot - R)), lift);
  const length = lerp(small, big, lift);
  const angle = base.angle - easeInOut(p) * turns * TAU;
  return {
    x: x - Math.sin(angle) * length * 0.5, y: y + Math.cos(angle) * length * 0.5,
    angle, length, squash: lerp(base.squash, 1.08, lift), stretch: lerp(base.stretch, 1, lift), flash: base.flash * (1 - lift),
  };
}

/** Position of the head centre for a pose. */
export function headPoint(g: Grip, length: number, reach = HEAD): { x: number; y: number } {
  const far = (g.length ?? length) * reach;
  return { x: g.x + Math.sin(g.angle) * far, y: g.y - Math.cos(g.angle) * far };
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

const N = 14;
const gripX = new Float32Array(N + 1);
const gripY = new Float32Array(N + 1);
const outX = new Float32Array(N + 1);
const outY = new Float32Array(N + 1);

/** Every trail's colours as fills, made once: deep, main, light. */
const INKS = Object.fromEntries(
  Object.entries(TRAILS).map(([id, t]) => [id, t.rgb.map((c) => `rgb(${c})`)]),
) as unknown as Record<HammerVisual, Trail>;
const GOLD_INKS: Trail = ['rgb(255,138,0)', 'rgb(255,205,40)', 'rgb(255,250,205)'];

/**
 * One blade of the smear: a point at arc step `from`, widest under the head. It covers the haft from
 * `mid` - `half` to `mid` + `half` (shares of the length) where it is widest.
 */
function blade(ctx: Ctx, L: number, from: number, to: number, mid: number, half: number, color: string, alpha: number): void {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = from; i <= to; i++) {
    const w = (mid + half * ((i - from) / (to - from)) ** 1.4) * L;
    if (i === from) ctx.moveTo(gripX[i]! + outX[i]! * w, gripY[i]! + outY[i]! * w);
    else ctx.lineTo(gripX[i]! + outX[i]! * w, gripY[i]! + outY[i]! * w);
  }
  for (let i = to; i >= from; i--) {
    const w = (mid - half * ((i - from) / (to - from)) ** 1.4) * L;
    ctx.lineTo(gripX[i]! + outX[i]! * w, gripY[i]! + outY[i]! * w);
  }
  ctx.closePath();
  ctx.fill();
}

/**
 * Comic smear behind the downswing, covering k0..k1 of the arc, in the hammer's own colours: flat
 * blades with sharp edges, each starting later and burning lighter than the one under it.
 * comet draws the long trail of the Cosmic Breaker; gold marks a hot streak.
 */
export function drawSmear(
  ctx: Ctx, keys: SwingKeys, k0: number, k1: number, alpha: number, style: 'white' | 'gold' | 'comet', time: number,
  visual: HammerVisual = trailVisual,
): void {
  if (alpha <= 0.02 || k1 - k0 < 0.03) return;
  const L = keys.length;
  for (let i = 0; i <= N; i++) {
    const g = downswing(keys, lerp(k0, k1, i / N));
    gripX[i] = g.x;
    gripY[i] = g.y;
    outX[i] = Math.sin(g.angle);
    outY[i] = -Math.cos(g.angle);
  }
  ctx.save();
  const look = TRAILS[visual] ?? TRAILS.wood;
  const own = INKS[visual] ?? INKS.wood;
  const hot = style === 'gold' ? GOLD_INKS : own;
  // wide enough to stand out all round a head as deep as a crown
  const wide = style === 'comet' || visual === 'starfall' || visual === 'ember' ? 0.62 : style === 'gold' ? 0.58 : 0.54;
  // the hammer turns about its middle, so the air is cut at both ends: past the crown, and by the pommel
  blade(ctx, L, 0, N, HEAD + 0.6, 0.25, own[0], alpha * 0.6);
  blade(ctx, L, 2, N, HEAD + 0.62, 0.17, hot[1], alpha * 0.92);
  blade(ctx, L, 4, N, HEAD + 0.66, 0.085, '#FFFFFF', alpha);
  blade(ctx, L, 1, N, -0.12, 0.11, hot[0], alpha * 0.55);
  blade(ctx, L, 3, N, -0.13, 0.05, hot[2], alpha * 0.9);
  // on a hot streak the special hammer's colour stays as the rim of the gold
  blade(ctx, L, 0, N, HEAD + 0.02, wide, own[0], alpha * 0.6);
  blade(ctx, L, 1, N, HEAD + 0.06, wide * 0.84, hot[0], alpha * 0.85);
  blade(ctx, L, 3, N, HEAD + 0.1, wide * 0.7, hot[1], alpha);
  blade(ctx, L, 5, N, HEAD + 0.16, wide * 0.5, hot[2], alpha);
  // the leading edge, white hot
  blade(ctx, L, 6, N, HEAD + wide * 0.88, 0.05, '#FFFFFF', alpha);
  // and one sliver cut loose outside the arc
  blade(ctx, L, 6, N - 1, HEAD + 0.93, 0.024, hot[2], alpha * 0.85);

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
