/**
 * How a worn skin looks on the stage and in the menus. Each skin is a module of its own in ./skins,
 * built from the parts art/skins_lib.py exports; this file finds the worn one and shows it.
 * Callers on the stage (renderer, Deep Dig) use drawStageHammer and drawSkinImpact;
 * menus use drawSkinPortrait and skinImageUrl.
 */
import { clamp, hash, TAU, type Ctx } from '../render/fxMath';
import { drawElementBack, drawElementFront, drawForceBands } from '../render/hammerElement';
import { drawHammer, drawHammerFire, hammerDesign, type HammerPose } from '../render/hammerRenderer';
import { setTrailVisual } from '../render/hammerSwing';
import { hasSprite, loadPack, spriteUrl } from '../render/sprites';
import type { HammerVisual, HitGrade } from '../shared/types';
import { additive, bolt, drawTrail, rays, ring, soft, starBurst, starHalo, starReach, starShimmer, starTrail, twinkle, dropFields, underBlast, withFields } from './skinFx';
import { BURST, drawLadder, trailOf, warmLadder } from './skinLadder';
import { skinModule } from './skins';
import { HY, ready, tellMood } from './skins/_kit';
import { SKIN_RARITIES, type SkinRarity } from './types';

let worn: string | null = null;
let settled = false;
const mood = tellMood();

/** The first frame comes first; then the stills, so the vault's cards have their pictures by the time it can be opened. */
const STILLS_AFTER_MS = 300;

/** The vault calls this on load and whenever the worn skin changes. */
export function setWornSkin(id: string | null): void {
  if (id !== worn) {
    mood.blows = mood.perfects = 0;
    dropFields();
    if (id) warmLadder(id);
  }
  worn = id;
  if (!settled && typeof window !== 'undefined') {
    settled = true;
    window.setTimeout(() => void whenStills(), STILLS_AFTER_MS);
  }
}

export const wornSkin = (): string | null => worn;

/** Is this one of the pictures the bench draws all the time: the worn skin whole (skins/<id>) or a part of it (skins/<id>_<part>)? */
export const ofWornSkin = (name: string): boolean =>
  worn !== null && (name === `skins/${worn}` || name.startsWith(`skins/${worn}_`));

/**
 * True when the worn skin draws its own swing trail (Rare and better), so the stage can leave
 * out the hammer's smear and after-images underneath it.
 */
export const skinOwnsTrail = (): boolean => {
  const look = worn ? skinModule(worn) : undefined;
  // until the art has loaded the plain hammer keeps its smear
  return !!look && !!(look.trail ?? starTrail()) && ready(worn!, look.meta);
};

/** How the player is doing, for the skins that show it. The stage sets it every frame. */
export function setSkinMood(streak: number, grade: HitGrade | null, sinceHit: number): void {
  mood.streak = streak;
  mood.fine = grade === 'PERFECT' || grade === 'JACKPOT';
  if (sinceHit < mood.since && sinceHit < 1) {
    // the clock since the last blow has started again: a new blow
    mood.blows++;
    mood.perfects = mood.fine ? mood.perfects + 1 : 0;
  }
  mood.since = sinceHit;
}

/** Colour of the last crystal found, '#rrggbb'. */
export function setSkinTint(color: string): void {
  mood.tint = color;
}

/** How many Titans are beaten at stage 3. */
export function setSkinTitans(count: number): void {
  mood.titans = count;
}

const UNIT = 100;
/** This long after a blow no show can be on: time to paint a light ahead. */
const QUIET = 6;

const calmQuery =
  typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
const calm = (): boolean => !!calmQuery?.matches;

// ---------------------------------------------------------------- stage
/** Size on the bench by rarity: a Legendary or Celestial is visibly the bigger tool. */
const STAGE_SIZE: Record<SkinRarity, number> = { COMMON: 1, RARE: 1, EPIC: 1.02, LEGENDARY: 1.07, CELESTIAL: 1.12, PRIMORDIAL: 1.25 };
const GROW_FROM = 18;
const BAND_SLIM = 0.62;

/** A streak charge on a skin: a gold halo and crackling arcs round the head. */
function charge(c: Ctx, k: number, time: number): void {
  additive(c, () => {
    soft(c, 0, HY, 78, '#ffb020', k * (0.42 + 0.08 * Math.sin(time * 9)));
    const step = Math.floor(time * 11);
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3 + hash(step + i) * 1.6;
      const b = a + 0.9;
      bolt(c, Math.cos(a) * 52, HY + Math.sin(a) * 36, Math.cos(b) * 52, HY + Math.sin(b) * 36, step * 5 + i, 1.1, '#59d6ff', k);
    }
  });
}

/**
 * The hammer waits close to the right edge and these heads are wider than a mallet. Measure
 * the gap beside the head: wide ornaments fold to fit it (spread 0..1), and `shift` (CSS px)
 * is how far the whole skin must still move inward.
 */
function fit(c: Ctx, pose: HammerPose, half: number): { spread: number; shift: number } {
  const m = c.getTransform();
  const scale = Math.hypot(m.a, m.b);
  const reach = pose.length * 0.8;
  const x = pose.x + Math.sin(pose.angle) * reach;
  const y = pose.y - Math.cos(pose.angle) * reach;
  const unit = pose.length / UNIT;
  if (!(scale > 0) || !(unit > 0)) return { spread: 1, shift: 0 };
  const room = (c.canvas.width - (m.a * x + m.c * y + m.e)) / scale; // CSS px to the right of the head
  return {
    spread: clamp((room / unit - 55) / 45, 0, 1),
    shift: clamp(half * unit - room, 0, pose.length * 0.2),
  };
}

/** The hammer as it appears in play: the worn skin if any, else `visual`. Grip at pose.x/y. `plain`: without the lights about its head. */
export function drawStageHammer(
  ctx: CanvasRenderingContext2D, visual: HammerVisual, pose: HammerPose, time: number, plain = false,
): void {
  const id = worn;
  const look = id ? skinModule(id) : undefined;
  const meta = look?.meta;
  if (!id || !look || !meta || !ready(id, meta)) {
    drawHammer(ctx, visual, pose, time);
    return;
  }
  setTrailVisual(visual);
  const s = pose.length / UNIT;
  if (!(s > 0)) return;
  const still = calm();
  const ghost = !!pose.ghost;
  const b = meta.parts.head ?? meta.parts.body!;
  const big = STAGE_SIZE[look.def.rarity];
  const { spread, shift } = fit(ctx, pose, (look.half ?? b[0] + b[2]) * big);
  ctx.save();
  ctx.globalAlpha *= pose.alpha ?? 1;
  ctx.imageSmoothingQuality = 'medium'; // the parts are drawn near their own size
  const trail = trailOf(look) ?? starTrail(); // the first star gives a plain skin its own ribbon
  if (trail && !ghost && !still) drawTrail(ctx, trail, pose.x - shift, pose.y, pose.angle, pose.length, time);
  ctx.translate(pose.x - shift, pose.y);
  ctx.rotate(pose.angle);
  const long = pose.stretch ?? 1;
  ctx.scale(s / Math.sqrt(long), s * long);
  // Heads differ in reach. Slide along the face so it meets the rock where the hammer would
  // (only as the swing comes down: at rest the grip stays where the hand is).
  ctx.translate(clamp(-pose.angle / 1.1, 0, 1) * (meta.face * big - hammerDesign(visual).face), 0);
  // the finer skins are bigger in the hand, growing upward so the pommel stays where it was
  ctx.translate(0, GROW_FROM);
  ctx.scale(big, big);
  ctx.translate(0, -GROW_FROM);
  if (!plain) drawElementBack(ctx, visual, pose, time, true); // the special hammer shows on every skin, behind its head
  if (pose.electric > 0.01 && !ghost) charge(ctx, pose.electric, time);
  if (!ghost && !plain) starHalo(ctx, 0, HY, 34, still ? 0 : time);
  withFields(mood.since > QUIET, () => look.draw({
    ctx, id, meta,
    t: still ? 0 : time,
    squash: 1 + (pose.squash - 1) * 0.45,
    flash: ghost ? 0 : pose.flash ?? 0,
    ghost, still, spread, down: still ? 0 : clamp(-pose.angle / 1.1, 0, 1), menu: false,
  }));
  if (!ghost && !still) starShimmer(ctx, 0, HY, 34, time);
  const under = meta.parts.head ? b[1] + b[3] + 5 : undefined;
  // Power's bands sit on the grip as slim rings, so the skin's own haft still shows between and below them
  const foot = (under ?? b[1] + b[3]) * (1 - BAND_SLIM);
  ctx.transform(0.94, 0, 0, BAND_SLIM, 0, foot);
  drawForceBands(ctx, pose, time, under);
  ctx.transform(1 / 0.94, 0, 0, 1 / BAND_SLIM, 0, -foot / BAND_SLIM);
  drawElementFront(ctx, visual, pose, time, under);
  ctx.restore();
  // the tree wears its streak as seasons; flames would set its crown alight
  if (id !== 'worldtree') drawHammerFire(ctx, pose, time);
}

/**
 * Draw a skin once through all it does, on a canvas of one pixel, so that every light, tint and white sheet it
 * mixes for itself exists before a show begins. Its parts must be decoded; false when they are not.
 */
export function warmSkin(id: string): boolean {
  const look = skinModule(id);
  if (!look || typeof document === 'undefined') return true;
  if (!ready(id, look.meta)) return false;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d');
  if (!ctx) return true;
  const draw = (t: number, flash = 0, spread = 1, down = 0): void => {
    ctx.save();
    look.draw({ ctx, id, meta: look.meta, t, squash: 1, flash, ghost: false, still: false, spread, down, menu: true });
    ctx.restore();
  };
  // the slowest habits come round in about twelve seconds
  for (let t = 0; t < 13; t += 0.3) draw(t);
  draw(0.1, 1);
  draw(0.2, 0, 0);
  draw(0.3, 0.5, 1, 1);
  return true;
}

/** Seconds a skin's impact burst lasts; calls with a larger age draw nothing. */
export const SKIN_IMPACT_SECONDS = 1.15;

/** How wide the light of a burst may be (of the target radius) and how strong; `share` is what a rock leaves of it that takes more blows. */
const BLAST = 1.15;
const CORE = 0.6;

/** The worn skin's own burst at the point of impact. `age` in seconds, `r` the target radius. */
export function drawSkinImpact(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, r: number, share = 1): void {
  const look = worn ? skinModule(worn) : undefined;
  if (!look || !(age >= 0) || age >= SKIN_IMPACT_SECONDS || !(r > 0)) return;
  ctx.save();
  ctx.translate(x, y);
  if (calm()) ring(ctx, 0, 0, r * 0.7, r * 0.05, '#ffffff', 1 - age / 0.4, 0.5);
  else {
    const u = (r / 100) * BURST;
    // the wide light of it is gone in a quarter of a second: the rock and its cracks are what the player looks for
    underBlast(r * BLAST, share * CORE * clamp((0.25 - age) / 0.12, 0, 1), () => {
      const tier = SKIN_RARITIES.indexOf(look.def.rarity);
      // what flies on after that steps back, so that the rock is seen to open
      ctx.globalAlpha *= 1 - 0.55 * clamp((age - 0.18) / 0.14, 0, 1);
      look.impact(ctx, mood.blows, age, u * starReach(tier));
      drawLadder(ctx, look, age, u);
      starBurst(ctx, age, u, tier, look.trail);
    });
  }
  ctx.restore();
}

// ---------------------------------------------------------------- menus
/** Light behind a portrait, so the rarity reads before the model does. */
function backdrop(c: Ctx, rarity: SkinRarity, size: number, t: number): void {
  const r = size / 2;
  if (rarity === 'COMMON') {
    soft(c, 0, 0, r * 0.9, '#ffe2b8', 0.18);
    return;
  }
  if (rarity === 'RARE') {
    soft(c, 0, 0, r, '#2fa8ff', 0.5);
    return;
  }
  if (rarity === 'EPIC') {
    soft(c, 0, 0, r, '#b03cff', 0.62);
    for (let i = 0; i < 8; i++) {
      const a = t * 0.35 + (i * Math.PI) / 4;
      twinkle(c, Math.cos(a) * r * 0.84, Math.sin(a) * r * 0.84, size * (i % 2 ? 0.018 : 0.03), '#e0a0ff', 0.8, a);
    }
    return;
  }
  if (rarity === 'PRIMORDIAL') {
    // living gold behind the black, and the dark of the stone round it
    soft(c, 0, 0, r, '#ff4a3d', 0.6);
    additive(c, () => rays(c, 0, 0, r * 0.12, r * 0.98, 16, '#ffe9a6', 0.3, t * 0.16));
    soft(c, 0, 0, r * 0.66, '#ffb62e', 0.5);
    return;
  }
  const star = rarity === 'CELESTIAL';
  soft(c, 0, 0, r, star ? '#1f4fd8' : '#ff9010', 0.66);
  additive(c, () => {
    if (star) {
      const cols = ['#8fe9ff', '#30c8ff', '#5f8cff', '#dff6ff'];
      cols.forEach((col, i) => rays(c, 0, 0, r * 0.12, r * 0.98, 4, col, 0.2, t * 0.22 + (i * Math.PI) / 8));
    } else {
      rays(c, 0, 0, r * 0.12, r * 0.98, 12, '#ffc850', 0.24, t * 0.2);
    }
  });
  soft(c, 0, 0, r * 0.62, star ? '#9fdcff' : '#ffd060', 0.4);
}

/** Animated portrait centred at (x, y) inside a size x size box. */
export function drawSkinPortrait(
  ctx: CanvasRenderingContext2D, id: string, x: number, y: number, size: number, time: number,
): void {
  const look = skinModule(id);
  const meta = look?.meta;
  if (!look || !meta || !(size > 0) || !ready(id, meta)) return;
  const still = calm();
  const t = still ? 0 : time;
  const [cx, cy, side] = meta.view;
  const s = (size * 0.9) / side;
  ctx.save();
  ctx.translate(x, y);
  ctx.imageSmoothingQuality = 'high';
  backdrop(ctx, look.def.rarity, size, t);
  ctx.rotate(-0.16 + Math.sin(t * 1.3) * 0.04);
  ctx.translate(0, Math.sin(t * 2) * size * 0.012);
  ctx.scale(s, s);
  ctx.translate(-cx, -cy);
  look.draw({ ctx, id, meta, t, squash: 1, flash: 0, ghost: false, still, spread: 1, down: 0, menu: true });
  ctx.restore();
}

/**
 * The skin upright in the hand of nobody, alive, with its grip at (x, y) and 100 of its units `unit` px long: what the
 * hammer room puts on its stand. SKIN_BOUNDS[id][2] is its outline in the same units. False while its parts are not here.
 */
export function drawSkinStanding(ctx: Ctx, id: string, x: number, y: number, unit: number, time: number, stars = 0, flash = 0): boolean {
  const look = skinModule(id);
  if (!look || !(unit > 0) || !ready(id, look.meta)) return false;
  const still = calm();
  const big = STAGE_SIZE[look.def.rarity];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unit / UNIT, unit / UNIT);
  ctx.translate(0, GROW_FROM * (1 - big));
  ctx.scale(big, big);
  ctx.imageSmoothingQuality = 'high';
  starHalo(ctx, 0, HY, 34, still ? 0 : time, stars);
  look.draw({ ctx, id, meta: look.meta, t: still ? 0 : time, squash: 1, flash, ghost: false, still, spread: 1, down: 0, menu: true });
  if (!still) starShimmer(ctx, 0, HY, 34, time, stars);
  ctx.restore();
  return true;
}

/** Every skin's still travels in one small pack; menus wait for this before they show cards. */
const STILLS = 'skins-stills';
export const whenStills = (): Promise<void> => loadPack(STILLS);

/** A still image of the skin for DOM use; '' until whenStills(), or when it has none. */
export function skinImageUrl(id: string): string {
  const name = `skins/stills_${id}`;
  const url = spriteUrl(name);
  if (!url && hasSprite(name)) void whenStills();
  return url ?? '';
}
