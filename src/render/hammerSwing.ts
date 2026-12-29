/**
 * Hammer choreography: rest, the lift, the held breath, the downswing, squash, recoil and twirls.
 * What the blow leaves in the air is drawn by hammerStrike.ts.
 */
import { KEY_TAIL, SIDE_WIDTH, type Stage } from '../shared/layout';
import { skinById } from '../vault/catalog';
import { wornSkin } from '../vault/skinArt';
import { SKIN_META } from '../vault/skinMeta';
import { skinModule } from '../vault/skins';
import type { SkinMeta } from '../vault/skins/_kit';
import { clamp, easeInOut, easeOutBack, easeOutCubic, lerp, TAU } from './fxMath';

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
/** Raised, the head leans back over the shoulder. */
const BACK_ANGLE = 0.26;
/** Raised it is further from us, and grows as it comes down: there is little room above the rock, so depth makes the height. */
const BACK_SCALE = 0.78;
/** At rest the head leans away from the rock. */
const REST_ANGLE = 0.11;
const REST_SCALE = 0.7;
/** A skin waits larger than a plain hammer: it is worn to be seen, even if its rim passes before the rock. */
const SKIN_REST = 1.25;
/** Drawn size at the top of the bounce, next to the size of the blow. */
const RECOIL_SCALE = 0.86;
/** Half the thickness of a head, as a share of the hammer's length. */
const HALF_DEEP = 0.28;
/** How far the pommel reaches below the grip. */
const POMMEL = 0.27;
/** A blow is this much longer than what fits whole under the header: smaller, it would lose its weight. */
const TIPS = 1.15;
/** How far the grip sinks midway through the downswing. */
const DIP = 0.05;
/** Held at the top, the head is pulled a little further back, like a spring. */
const COIL = 0.17;
/** Share of the wind-up spent lifting; the rest of it is the held breath. */
const LIFT = 0.84;
/** What hangs over the hammer in the right corner (streak pill, vault, its key count) ends this far below the stage's top. */
export const STREAK_FOOT = 129;
const cornerFoot = (stage: Stage): number => stage.side.vault.y + stage.side.vault.h + KEY_TAIL - stage.y;
/** Share of the swing spent winding up. */
export const ANTICIPATION = 0.5;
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

  // Raised above the point of impact, as high as the header lets it, beside the corner buttons and never under them.
  const T = L * BACK_SCALE;
  const landed = headPoint(keys.hit, L);
  const backX = Math.min(headX, landed.x + L * 0.42, width - SIDE_WIDTH - T * 0.36);
  const backY = Math.max(stage.y + T * Math.max(0.35, bulk.high * 0.8), landed.y - L * 0.34);
  headAt(keys.back, backX, Math.min(backY, landed.y + L * 0.12), BACK_ANGLE, T);
  keys.back.length = T;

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
  g.y += Math.sin(k * Math.PI) * DIP * keys.length;
  g.angle += left * COIL;
  g.length = lerp(keys.back.length ?? keys.length, keys.length, k);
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

/**
 * The lift: the head is heavy, so the grip goes first and drags it up beside the rock, a little past the top. Then
 * a held breath, in which it leans back like a spring. Then it falls, faster and faster.
 */
export function swingPose(keys: SwingKeys, from: Grip, t: number): Posed {
  if (t < ANTICIPATION) {
    const w = t / ANTICIPATION;
    const u = clamp(w / LIFT, 0, 1);
    const size = from.length ?? poseLength(keys, from);
    const T = keys.back.length ?? keys.length;
    const length = lerp(size, T, easeOutCubic(u));
    const a = headPoint(from, size);
    const b = headPoint(keys.back, T);
    // in from the edge first and up second: the buttons of the corner hang between
    const x = lerp(a.x, b.x, easeOutCubic(u));
    const y = lerp(a.y, b.y, easeOutBack(u * u * (1.7 - 0.7 * u), 1.1));
    const lag = Math.sin(u * Math.PI);
    const coil = easeInOut(clamp((w - 0.6) / 0.4, 0, 1));
    // caught in the middle of a twirl, it takes the short way round, from the size it has
    const near = Math.round((keys.back.angle - from.angle) / TAU) * TAU;
    const angle = lerp(from.angle + near, keys.back.angle, easeInOut(u)) + lag * 0.24 + coil * COIL;
    return {
      x: x - Math.sin(angle) * length * HEAD, y: y + Math.cos(angle) * length * HEAD,
      angle, length, squash: 1 - 0.1 * lag - 0.08 * coil, stretch: 1 + 0.08 * lag - 0.03 * coil, flash: 0,
      gleam: 0.8 * clamp((w - 0.55) * 2.6, 0, 1),
    };
  }
  const v = (t - ANTICIPATION) / (1 - ANTICIPATION);
  const k = v ** 2.7;
  return {
    ...downswing(keys, k),
    squash: lerp(0.92, 1.3, k),
    stretch: 0.97 + 0.05 * k + 0.14 * Math.sin(k * Math.PI * 0.8),
    flash: 0,
    gleam: 0.8 * clamp(1 - v * 2, 0, 1),
  };
}

/** What came of the blow: it decides how the hammer leaves the stone. */
export type Landing = 'good' | 'fine' | 'glance';

/** Pose after the impact: bite and shudder, a short heavy bounce, settle back to rest. */
export function recoilPose(keys: SwingKeys, age: number, landing: Landing = 'good'): Posed {
  const HOLD = 0.09;
  const UP = 0.27;
  const q = Math.max(0, age - HOLD);
  // it gives at once and firms up while the picture is held (the hold slows this clock to a crawl)
  const squash = 1 - (landing === 'glance' ? 0.16 : 0.42) * Math.exp(-age * 34) - 0.2 * Math.exp(-q * 9) * Math.sin(q * 26);
  // a blink of heat, not a white-out: the hammer is seen in the very frame that is held
  const flash = landing === 'glance' ? 0 : (landing === 'fine' ? 0.28 : 0.16) * clamp(1 - age / 0.008, 0, 1);
  if (age < HOLD) {
    const left = 1 - age / HOLD;
    if (landing === 'glance') {
      // it finds no hold: the face skids off along the stone, the haft kicks
      const slip = easeOutCubic(age / HOLD);
      return {
        x: keys.hit.x + keys.length * 0.12 * slip, y: keys.hit.y + keys.length * 0.05 * slip, length: keys.length,
        angle: keys.hit.angle - 0.2 * slip + Math.sin(age * 230) * 0.07 * left, squash, stretch: 1, flash,
      };
    }
    const shudder = Math.sin(age * 260) * (landing === 'fine' ? 0.045 : 0.028) * left;
    // its own weight drives the head on into the stone before it stops
    const bite = keys.length * (landing === 'fine' ? 0.075 : 0.05) * Math.exp(-age * 24);
    return {
      x: keys.hit.x - Math.cos(HIT_ANGLE) * bite, y: keys.hit.y - Math.sin(HIT_ANGLE) * bite,
      length: keys.length, angle: keys.hit.angle - 0.05 * left + shudder, squash, stretch: 0.94, flash,
    };
  }
  const high = keys.recoil.length ?? keys.length;
  if (age < UP) {
    const u = (age - HOLD) / (UP - HOLD);
    const k = easeOutBack(u, landing === 'fine' ? 1.5 : 0.9);
    const length = lerp(keys.length, high, easeOutCubic(u));
    const from: Grip = landing === 'glance'
      ? { x: keys.hit.x + keys.length * 0.12, y: keys.hit.y + keys.length * 0.05, angle: keys.hit.angle - 0.2 } : keys.hit;
    return { ...mix(from, keys.recoil, k), length, squash, stretch: lerp(0.94, 1.05, k), flash };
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
