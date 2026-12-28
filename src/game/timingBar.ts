/**
 * The sweep meter and the re-cut dial. Owned by the STAGE agent.
 * An instrument in brass and peacock enamel: lit amber, green and gold inlays in a deep channel, and a
 * ruby pointer with a soft trail. Its pictures are painted once (see render/meterArt.ts), so a frame is
 * a few sprite blits.
 */
import { backingSprite, glowSprite } from '../render/fxSprites';
import {
  ARROW_H, ARROW_W, bezelOf, brass, capsule, DIAL_PAD, EDGE, HALO_PAD, jewel, makeSprite, NEEDLE_FOOT, NEEDLE_TOP, NEEDLE_W,
  PAD, paintArrow, paintBand, paintBandLit, paintEmber, paintGlass, paintHalo, paintHousing, paintNeedle, paintPulse, paintRing,
  paintStar, paintTag, paintTrail, paintWindow, PROUD, PULSE_H, PULSE_W, STAR, TAG_H, TAG_W, TRACK, TRAIL_H, TRAIL_W, WINDOW_PAD,
} from '../render/meterArt';
import { bodyFont, CREAM, displayFont, formatNum } from '../shared/theme';
import type { HitGrade, RenderView, Zones } from '../shared/types';
import { gradeForNeedle, RECUT_TIMEOUT } from './balance';
import { PATTERN_PAY, patternPay } from './pattern';
import { inArc, TAU, type RecutDialState } from './dialState';
import { drawRuleMarks } from '../render/fxPlaceRule';

type Ctx = CanvasRenderingContext2D;
type Rect = { x: number; y: number; w: number; h: number };

/** Band colours. Grade words elsewhere use the same ones, so colour teaches the meter. */
export const GRADE_COLOR: Record<HitGrade, string> = {
  MISS: '#D2C4AE',
  GOOD: '#F2AC38',
  PERFECT: '#6BEA2E',
  JACKPOT: '#FFD84A',
};

/** The light of a miss. */
const MISS_LIGHT = '#FF6B86';
const lightOf = (grade: HitGrade): string => (grade === 'MISS' ? MISS_LIGHT : GRADE_COLOR[grade]);

/** The lights of a blow, painted while the rock waits (see render/rehearsal.ts). */
export function warmMeter(): void {
  for (const c of ['#FFFFFF', '#FFF09A', '#FFB347', MISS_LIGHT, GRADE_COLOR.GOOD, GRADE_COLOR.PERFECT, GRADE_COLOR.JACKPOT]) glowSprite(c);
  for (const grade of ['MISS', 'GOOD', 'PERFECT', 'JACKPOT'] as const) pulseSprite(grade);
  star();
}

const FLASH_SECONDS = 0.55;
const GHOST_SECONDS = 0.5;
/** The soft trail covers where the marker was over this long. */
const TRAIL_SECONDS = 0.16;
/** The housing gives this many pixels when the hammer lands, and the light runs to its ends in this long. */
const DROP = 2;
const DROP_SECONDS = 0.34;
const PULSE_SECONDS = 0.5;

let motionQuery: MediaQueryList | null | undefined;
function reducedMotion(): boolean {
  if (motionQuery === undefined) {
    motionQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  }
  return motionQuery?.matches ?? false;
}

// ------------------------------------------------------------------ pictures, painted once

const housing = {
  w: 0, h: 0, dpr: 0,
  frame: undefined as HTMLCanvasElement | undefined,
  ember: undefined as HTMLCanvasElement | undefined,
  glass: undefined as HTMLCanvasElement | undefined,
};

/** The housing, its coals and its glass, all three at once: none may be painted in the middle of a blow. */
function housingFor(w: number, h: number, dpr: number): typeof housing {
  const k = housing;
  if (!k.frame || k.w !== w || k.h !== h || k.dpr !== dpr) {
    k.w = w;
    k.h = h;
    k.dpr = dpr;
    k.frame = makeSprite(w + PAD * 2, h + PAD * 2, dpr, (ctx) => paintHousing(ctx, w, h), k.frame);
    // the coals are all glow: half the pixels do
    k.ember = makeSprite(w + PAD * 2, h + PAD * 2, Math.max(1, dpr * 0.75), (ctx) => paintEmber(ctx, w, h), k.ember);
    k.glass = makeSprite(w, h, dpr, (ctx) => paintGlass(ctx, w, h), k.glass);
  }
  return k;
}

const pulses: Partial<Record<HitGrade, HTMLCanvasElement>> = {};
function pulseSprite(grade: HitGrade): HTMLCanvasElement {
  return (pulses[grade] ??= makeSprite(PULSE_W, PULSE_H, 1, (ctx) => paintPulse(ctx, lightOf(grade))));
}

let starImg: HTMLCanvasElement | null = null;
const star = (): HTMLCanvasElement => (starImg ??= makeSprite(STAR, STAR, 2, paintStar));

/** One green: the amber band and, standing proud of it, the Perfect window with its jackpot core. */
interface Block {
  travel: number;
  h: number;
  dpr: number;
  z: Zones;
  bandW: number;
  windowW: number;
  band: HTMLCanvasElement | undefined;
  window: HTMLCanvasElement | undefined;
  /** The same two with their lamps turned up, laid over them while the marker is there. */
  bandLit: HTMLCanvasElement | undefined;
  halo: HTMLCanvasElement | undefined;
}
const newBlock = (): Block => ({
  travel: 0, h: 0, dpr: 0, z: { center: 0, second: null, jackpotHalf: 0, perfectHalf: 0, goodHalf: 0 },
  bandW: 0, windowW: 0, band: undefined, window: undefined, bandLit: undefined, halo: undefined,
});
/** Twin greens are narrower: two sets, so a twin rock and the next plain one never repaint each other's. */
const blocks = [newBlock(), newBlock()] as const;

/** The painted green for these zones. A green that shrinks keeps the picture it began with, drawn narrower. */
function blockFor(travel: number, h: number, dpr: number, z: Zones, shrinking: boolean): Block {
  const b = blocks[z.second ? 1 : 0];
  const same = b.travel === travel && b.h === h && b.dpr === dpr && b.z.goodHalf === z.goodHalf;
  if (same && ((b.z.perfectHalf === z.perfectHalf && b.z.jackpotHalf === z.jackpotHalf) ||
    (shrinking && z.perfectHalf <= b.z.perfectHalf && z.perfectHalf >= b.z.perfectHalf * 0.69))) return b;
  b.travel = travel;
  b.h = h;
  b.dpr = dpr;
  b.z.jackpotHalf = z.jackpotHalf;
  b.z.perfectHalf = z.perfectHalf;
  b.z.goodHalf = z.goodHalf;
  b.bandW = z.goodHalf * 2 * travel;
  b.windowW = z.perfectHalf * 2 * travel;
  b.band = makeSprite(b.bandW, h, dpr, (ctx) => paintBand(ctx, b.bandW, h), b.band);
  b.bandLit = makeSprite(b.bandW, h, dpr, (ctx) => paintBandLit(ctx, b.bandW, h), b.bandLit);
  b.window = makeSprite(b.windowW + WINDOW_PAD * 2, h + (PROUD + WINDOW_PAD) * 2, dpr, (ctx) =>
    paintWindow(ctx, b.windowW, h, b.z, travel), b.window);
  b.halo = makeSprite(b.windowW + HALO_PAD * 2, h + (PROUD + HALO_PAD) * 2, dpr, (ctx) => paintHalo(ctx, b.windowW, h), b.halo);
  return b;
}

/** Lay one amber band in the channel with its middle at `cx`, its lamp turned up by `lit`. */
function drawBand(ctx: Ctx, b: Block, rect: Rect, cx: number, lit: number): void {
  const { y, w, h } = rect;
  const bx = cx - b.bandW / 2;
  const over = bx < rect.x + 3 || bx + b.bandW > rect.x + w - 3;
  if (over) {
    // a green near an end runs under the frame
    ctx.save();
    capsule(ctx, rect.x + 1, y, w - 2, h);
    ctx.clip();
  }
  ctx.drawImage(b.band!, bx, y, b.bandW, h);
  if (lit > 0.02) {
    const base = ctx.globalAlpha;
    ctx.globalAlpha = base * lit;
    ctx.drawImage(b.bandLit!, bx, y, b.bandW, h);
    ctx.globalAlpha = base;
  }
  if (over) ctx.restore();
}

/** And the Perfect window over the glass, with the light round it while a tap would be Perfect. */
function drawWindow(ctx: Ctx, b: Block, rect: Rect, cx: number, narrow: number, lit: number): void {
  const { y, h } = rect;
  if (lit > 0.02) {
    const base = ctx.globalAlpha;
    const hw = (b.windowW + HALO_PAD * 2) * narrow;
    ctx.globalAlpha = base * lit;
    ctx.drawImage(b.halo!, cx - hw / 2, y - PROUD - HALO_PAD, hw, h + (PROUD + HALO_PAD) * 2);
    ctx.globalAlpha = base;
  }
  const ww = (b.windowW + WINDOW_PAD * 2) * narrow;
  ctx.drawImage(b.window!, cx - ww / 2, y - PROUD - WINDOW_PAD, ww, h + (PROUD + WINDOW_PAD) * 2);
}

let arrow: HTMLCanvasElement | null = null;
const arrowSprite = (dpr: number): HTMLCanvasElement =>
  (arrow ??= makeSprite(ARROW_W, ARROW_H, Math.max(2, dpr), paintArrow));

/** Arrows on both sides of the window: outwards for one that slides, inwards for one that closes. */
function drawArrows(ctx: Ctx, cx: number, cy: number, half: number, inward: boolean, bob: number, dpr: number): void {
  const img = arrowSprite(dpr);
  for (let side = -1; side <= 1; side += 2) {
    ctx.save();
    ctx.translate(cx + side * (half + 14 + bob), cy);
    ctx.scale(inward ? -side : side, 1);
    ctx.drawImage(img, -ARROW_W / 2, -ARROW_H / 2, ARROW_W, ARROW_H);
    ctx.restore();
  }
}

let warmFor = 0;
/** Paint what a patterned rock will need on a quiet bench, so no rock makes a canvas as it lands. */
function warm(travel: number, h: number, dpr: number, z: Zones): void {
  if (warmFor === dpr) return;
  warmFor = dpr;
  for (const pay of [PATTERN_PAY.offset, PATTERN_PAY.twin, PATTERN_PAY.shrink]) tagSprite(pay, dpr);
  arrowSprite(dpr);
  if (!z.second) blockFor(travel, h, dpr, { ...z, second: { center: 0.7, scale: 1 } }, false);
}

const tags = new Map<number, HTMLCanvasElement>();
/** What the harder pattern pays, on a brass-rimmed plate. One per figure, painted when first needed. */
function tagSprite(pay: number, dpr: number): HTMLCanvasElement {
  let t = tags.get(pay);
  if (!t) {
    t = makeSprite(TAG_W, TAG_H, Math.max(2, dpr), (ctx) => paintTag(ctx, pay));
    tags.set(pay, t);
  }
  return t;
}

// ------------------------------------------------------------------ needle and trail

let needle: HTMLCanvasElement | null = null;
let needleKey = '';
function needleSprite(h: number, dpr: number): HTMLCanvasElement {
  const key = `${h}|${dpr}`;
  if (!needle || key !== needleKey) {
    needleKey = key;
    needle = makeSprite(NEEDLE_W, h + NEEDLE_TOP + NEEDLE_FOOT, dpr, (ctx) => paintNeedle(ctx, h), needle ?? undefined);
  }
  return needle;
}

let trail: HTMLCanvasElement | null = null;
const trailSprite = (): HTMLCanvasElement => (trail ??= makeSprite(TRAIL_W, TRAIL_H, 1, paintTrail));

/**
 * How fast and which way the marker is going, read back from the needle the engine grades,
 * so the trail stays true at any frame rate and through the bounce at either end.
 */
const motionOf = { at: -1, pos: 0.5, speed: 0, dir: 1, geode: -1 };

function trackMotion(view: RenderView): void {
  const m = motionOf;
  const dt = view.time - m.at;
  if (dt === 0 && m.geode === view.geode.id) return;
  if (view.lockedNeedle !== null || m.geode !== view.geode.id || dt < 0 || dt > 0.2) {
    m.speed = 0;
  } else {
    const expected = m.pos + m.dir * m.speed * dt;
    const d = view.needle - m.pos;
    let inst = Math.abs(d) / dt;
    if (m.speed > 0 && expected > 1) {
      m.dir = -1;
      inst = (2 - m.pos - view.needle) / dt;
    } else if (m.speed > 0 && expected < 0) {
      m.dir = 1;
      inst = (m.pos + view.needle) / dt;
    } else if (Math.abs(d) > 1e-6) m.dir = d > 0 ? 1 : -1;
    m.speed = m.speed === 0 ? inst : m.speed + (inst - m.speed) * Math.min(1, dt * 14);
  }
  m.at = view.time;
  m.pos = view.needle;
  m.geode = view.geode.id;
}

/** The streak behind the marker. Where it has just bounced, the older part folds back off the wall. */
function drawTrail(ctx: Ctx, left: number, travel: number, y: number, h: number, alpha: number): void {
  const m = motionOf;
  const len = Math.min(0.24, m.speed * TRAIL_SECONDS);
  if (len * travel < 2) return;
  const img = trailSprite();
  const wall = m.dir > 0 ? m.pos : 1 - m.pos; // distance already covered since the last bounce
  const near = Math.min(len, wall);
  const base = ctx.globalAlpha;
  // one strip from the head (distance a behind) to distance b behind, along direction `dir`
  const strip = (from: number, to: number, a: number, b: number, dir: number): void => {
    const x0 = left + travel * from;
    const x1 = left + travel * to;
    const w = Math.abs(x1 - x0);
    if (w < 0.5) return;
    const sx = (TRAIL_W * a) / len;
    const sw = Math.max(0.5, (TRAIL_W * (b - a)) / len);
    ctx.save();
    ctx.translate(x0, y);
    ctx.scale(-dir, 1); // the sprite's solid end sits at `from`, nearest the head
    ctx.drawImage(img, sx, 0, sw, TRAIL_H, 0, 0, w, h);
    ctx.restore();
  };
  ctx.globalAlpha = base * alpha;
  // the part since the bounce (or all of it), ending at the head
  strip(m.pos, m.pos - m.dir * near, 0, near, m.dir);
  if (len > near) {
    const end = m.dir > 0 ? 0 : 1;
    strip(end, end + m.dir * (len - near), near, len, -m.dir);
  }
  ctx.globalAlpha = base;
}

/** Deterministic scatter for strike sparks. */
const jitter = (n: number): number => {
  const v = Math.sin(n * 91.7 + 4.1) * 43758.5453;
  return v - Math.floor(v);
};

/** Sparks thrown from the strike point; no state, so nothing is allocated or left behind. */
function sparks(ctx: Ctx, x: number, y: number, age: number, n: number, color: string, reach: number): void {
  const life = 0.45;
  if (age >= life) return;
  const k = age / life;
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / n - 0.5) * Math.PI * 1.7 + (jitter(i) - 0.5) * 0.4 + (i % 4 === 0 ? Math.PI : 0);
    const v = reach * (0.55 + jitter(i + 7) * 0.75);
    const out = v * (1 - (1 - k) ** 3);
    const px = x + Math.cos(a) * out * 1.25;
    const py = y + Math.sin(a) * out * 0.8 + 26 * k * k;
    const tail = 7 * (1 - k) + 1;
    ctx.strokeStyle = i % 3 === 0 ? '#FFFFFF' : color;
    ctx.lineWidth = 3 * (1 - k) + 0.6;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px - Math.cos(a) * tail, py - Math.sin(a) * tail);
    ctx.stroke();
  }
}

// ------------------------------------------------------------------ lock memory

interface Lock {
  geode: number;
  pos: number;
  grade: HitGrade;
  at: number;
  releasedAt: number | null;
}

const lock: Lock = { geode: -1, pos: -1, grade: 'GOOD', at: 0, releasedAt: null };
let locked = false;

function trackLock(view: RenderView): void {
  if (lock.geode !== view.geode.id || view.time < lock.at) locked = false;
  const grade = view.swing?.grade ?? view.lastGrade;
  if (view.lockedNeedle !== null && grade) {
    if (!locked || lock.releasedAt !== null || lock.pos !== view.lockedNeedle) {
      lock.geode = view.geode.id;
      lock.pos = view.lockedNeedle;
      lock.grade = grade;
      lock.at = view.time;
      lock.releasedAt = null;
      locked = true;
    }
  } else if (locked) {
    if (lock.releasedAt === null) lock.releasedAt = view.time;
    else if (view.time - lock.releasedAt > GHOST_SECONDS) locked = false;
  }
}

// ------------------------------------------------------------------ landing and heat

/** Where the hammer last came down. The tap lights the green; the landing moves the housing. */
const landing = { at: -99, pos: 0.5, grade: 'GOOD' as HitGrade, swinging: false };

function trackLanding(view: RenderView): void {
  const l = landing;
  if (view.swing) {
    l.swinging = !view.swing.isAuto;
    l.grade = view.swing.grade;
    l.pos = view.lockedNeedle ?? view.needle;
  } else if (l.swinging) {
    l.swinging = false;
    l.at = view.time;
  }
  if (view.time < l.at) l.at = -99;
}

/** How far the enamel has gone to coals, 0 to 1. It follows the streak without a jump. */
const heat = { v: 0, at: -1 };

function trackHeat(view: RenderView): number {
  const want = view.feverActive ? 1 : view.streak < 2 ? 0 : 1 - Math.exp((1 - view.streak) / 5);
  const dt = view.time - heat.at;
  heat.v = dt < 0 || dt > 1 ? want : heat.v + (want - heat.v) * Math.min(1, dt * (want < heat.v ? 4 : 7));
  heat.at = view.time;
  return heat.v;
}

/** The zone that was hit answers this strongly, for this long (s). */
const PULSE_LIGHT = 0.4;
const PULSE_FOR = 0.12;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** Light in the grade's colour runs out both ways from the hit, and lights the jewel at each end. */
function drawPulse(ctx: Ctx, rect: Rect, px: number, age: number, grade: HitGrade): void {
  const k = age / PULSE_SECONDS;
  if (k < 0 || k >= 1) return;
  const B = bezelOf(rect.h);
  const img = pulseSprite(grade);
  const base = ctx.globalAlpha;
  const front = (1 - (1 - k) ** 2) * (rect.w + 40);
  const top = rect.y - B;
  const tall = rect.h + B * 2;
  ctx.globalCompositeOperation = 'lighter';
  for (let dir = -1; dir <= 1; dir += 2) {
    const end = dir > 0 ? rect.x + rect.w + B - px : px - rect.x + B;
    const from = Math.max(0, front - PULSE_W);
    const to = Math.min(end - 2, front);
    if (to - from > 1) {
      ctx.globalAlpha = base * (grade === 'MISS' ? 0.45 : 0.95) * (1 - k) ** 0.7;
      ctx.save();
      ctx.translate(px, 0);
      ctx.scale(dir, 1);
      ctx.drawImage(img, from - (front - PULSE_W), 0, to - from, PULSE_H, from, top, to - from, tall);
      ctx.restore();
    }
    const lamp = grade === 'MISS' ? 0 : clamp01((front - end) / 14) * (1 - k) ** 0.5;
    if (lamp > 0.02) {
      const r = 20 + 8 * lamp;
      ctx.globalAlpha = base * lamp;
      ctx.drawImage(glowSprite(lightOf(grade)), px + dir * end - r, rect.y + rect.h / 2 - r, r * 2, r * 2);
      ctx.globalAlpha = base * lamp * 0.8;
      ctx.drawImage(glowSprite('#FFFFFF'), px + dir * end - r * 0.45, rect.y + rect.h / 2 - r * 0.55, r * 0.9, r * 1.1);
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = base;
}

// ------------------------------------------------------------------ meter

const STRIKE_SPARKS: Record<HitGrade, number> = { MISS: 0, GOOD: 8, PERFECT: 14, JACKPOT: 22 };
const FORCE: Record<HitGrade, number> = { MISS: 0.5, GOOD: 0.8, PERFECT: 1.1, JACKPOT: 1.5 };
/** How far a sliding green goes from the middle, plus its half width: where its stops stand. */
const SLIDE_REACH = 0.12;

/** The sweep meter inside rect. No words: the grade is announced once, by the stage. */
export function drawTimingBar(ctx: Ctx, rect: Rect, view: RenderView, dpr = 2): void {
  const { w, h } = rect;
  if (w <= 0 || h <= 0) return;
  trackLock(view);
  trackMotion(view);
  trackLanding(view);
  const hot = trackHeat(view);
  const calm = reducedMotion();
  const z = view.zones;
  const B = bezelOf(h);
  const travel = w - EDGE * 2;
  const left = rect.x + EDGE;
  const middle = rect.x + w / 2;
  // the green the marker is nearer to: what lights up, and what a strike is measured on
  const twin = z.second;
  const inSecond = twin !== null && Math.abs(view.needle - twin.center) < Math.abs(view.needle - z.center);
  const centre = inSecond ? twin.center : z.center;
  const mid = left + travel * centre;
  const cy = rect.y + h / 2;
  const base = ctx.globalAlpha;
  // step back while the reward plays out
  const split = view.split;
  const quiet = split ? 1 - 0.45 * Math.min(1, Math.max(0, (split.t - 0.4) / 0.3)) : 1;
  const full = base * quiet;
  ctx.save();
  ctx.globalAlpha = full;

  const held = view.lockedNeedle !== null;
  const age = locked ? view.time - lock.at : 99;
  const striking = locked && lock.releasedAt === null && age < FLASH_SECONDS;
  const landed = view.time - landing.at;

  // the tap squeezes the meter a little (and shakes it on a miss); the hammer's landing knocks it down
  if (striking && !calm && age < 0.24) {
    const k = age / 0.24;
    const punch = Math.sin(Math.PI * k) * (1 - k * 0.5) * FORCE[lock.grade];
    ctx.translate(middle + (lock.grade === 'MISS' ? Math.sin(age * 90) * 4 * (1 - k) : 0), cy);
    ctx.scale(1 + 0.012 * punch, 1 + 0.07 * punch);
    ctx.translate(-middle, -cy);
  }
  if (!calm && landed < DROP_SECONDS) {
    const k = landed / DROP_SECONDS;
    ctx.translate(0, DROP * FORCE[landing.grade] * Math.exp(-4 * k) * Math.cos(8 * k));
  }

  // ---- the housing, and its coals under a streak
  const art = housingFor(w, h, dpr);
  ctx.drawImage(art.frame!, rect.x - PAD, rect.y - PAD, w + PAD * 2, h + PAD * 2);
  if (hot > 0.02) {
    ctx.globalAlpha = full * Math.min(1, hot * 1.35) * (calm ? 0.95 : 0.93 + 0.07 * Math.sin(view.time * 5.3) * Math.sin(view.time * 3.1 + 1));
    ctx.drawImage(art.ember!, rect.x - PAD, rect.y - PAD, w + PAD * 2, h + PAD * 2);
    ctx.globalAlpha = full;
  }

  // ---- the greens. What a tap right now would earn lights up, so its worth reads at a glance
  const rock = view.geode;
  const closing = rock.pattern === 'shrink' && rock.hitsDone >= rock.hitsNeeded - 1;
  const block = blockFor(travel, h, dpr, z, closing);
  const off = Math.abs(view.needle - centre);
  // one short pulse of the zone that was hit, never as bright as what happens on the stone
  const flash = striking ? PULSE_LIGHT * Math.max(0, 1 - age / PULSE_FOR) : 0;
  const lit = (half: number): number => (off > half ? 0 : Math.min(1, 0.5 + (half - off) / 0.03));
  const litGood = held ? (lock.grade === 'GOOD' ? flash : 0) : lit(z.goodHalf);
  const litPerfect = held ? (lock.grade === 'PERFECT' || lock.grade === 'JACKPOT' ? flash : 0) : lit(z.perfectHalf);
  const first = left + travel * z.center;
  const other = twin ? left + travel * twin.center : 0;
  drawBand(ctx, block, rect, first, inSecond ? 0 : litGood);
  if (twin) drawBand(ctx, block, rect, other, inSecond ? litGood : 0);
  ctx.drawImage(art.glass!, rect.x, rect.y, w, h);
  if (rock.pattern === 'drift' && !split) {
    // the stops this green slides between
    const reach = (SLIDE_REACH + z.perfectHalf) * travel + 5;
    for (let side = -1; side <= 1; side += 2) {
      ctx.fillStyle = '#2A1203';
      ctx.fillRect(middle + side * reach - 2.5, rect.y + 4, 5, h - 8);
      ctx.fillStyle = '#FFE9A6';
      ctx.fillRect(middle + side * reach - 1.2, rect.y + 5.2, 2.4, h - 10.4);
    }
  }
  drawWindow(ctx, block, rect, first, z.perfectHalf / block.z.perfectHalf, inSecond ? 0 : litPerfect);
  if (twin) drawWindow(ctx, block, rect, other, 1, inSecond ? litPerfect : 0);
  if (!split && (closing || rock.pattern === 'drift')) {
    const bob = calm || held ? 0 : 1.8 * Math.sin(view.time * 6);
    drawArrows(ctx, first, cy, z.perfectHalf * travel, closing, bob, dpr);
  }
  if (view.phase === 'IDLE' && view.time - rock.spawnedAt > 1) warm(travel, h, dpr, z);
  const pay = patternPay(rock);
  if (pay > 1 && !split) drawTag(ctx, rect, view, pay, striking && lock.grade !== 'MISS' ? age : -1, calm, dpr);

  const zone = gradeForNeedle(view.needle, z);
  // smooth swell of the sweet spot as the marker closes on it
  const d = (view.needle - centre) / Math.max(0.01, z.jackpotHalf * 2.6);
  const near = held ? 0 : Math.exp(-d * d);
  if (near > 0.02) {
    const gr = h * (1.15 + (calm ? 0 : near * 0.45));
    ctx.globalAlpha = full * near * 0.4;
    ctx.drawImage(glowSprite('#FFF09A'), mid - gr * 0.7, cy - gr, gr * 1.4, gr * 2);
    ctx.globalAlpha = full;
  }
  // a glint climbs slowly up the gold
  if (!calm && !held && !split) {
    const u = (view.time % 2.8) / 1.5;
    if (u < 1) {
      const gy = cy + (h / 2 + PROUD - 4) * (1 - 2 * u);
      const r = 9 * Math.sin(Math.PI * u);
      glint(ctx, first, gy, r);
      if (twin) glint(ctx, other, gy, r);
    }
  }

  // band flash
  if (striking) {
    const miss = lock.grade === 'MISS';
    const good = lock.grade === 'GOOD';
    const half = lock.grade === 'JACKPOT' ? Math.max(z.jackpotHalf, 0.03) : lock.grade === 'PERFECT' ? z.perfectHalf : z.goodHalf;
    ctx.globalAlpha = full * flash;
    ctx.fillStyle = miss ? '#FF4F6E' : lock.grade === 'PERFECT' ? '#F2FF8A' : '#FFFFFF';
    const from = miss ? rect.x + 1 : Math.max(rect.x + 2, mid - half * travel);
    const to = miss ? rect.x + w - 1 : Math.min(rect.x + w - 2, mid + half * travel);
    const proud = miss || good ? -2 : PROUD - 1;
    capsule(ctx, from, rect.y - proud, to - from, h + proud * 2, miss ? h / 2 : 6);
    ctx.fill();
    ctx.globalAlpha = full;
  }
  // only a Jackpot runs on along the whole meter, and only once the first crack has been seen
  if (!calm && landing.grade === 'JACKPOT') drawPulse(ctx, rect, left + travel * landing.pos, landed - 0.26, landing.grade);

  // ghost of the last strike, once the needle is moving again (Mega-Geode)
  if (locked && lock.releasedAt !== null) {
    const k = Math.min(1, (view.time - lock.releasedAt) / GHOST_SECONDS);
    ctx.globalAlpha = full * 0.55 * (1 - k);
    ctx.fillStyle = GRADE_COLOR[lock.grade];
    capsule(ctx, left + travel * lock.pos - 3, rect.y - 4, 6, h + 8);
    ctx.fill();
    ctx.globalAlpha = full;
  }

  if (!split) drawRuleMarks(ctx, rect, view, left, travel, full);

  // ---- the marker: trail, two fading images of itself, light, jewel
  const x = left + travel * view.needle;
  const jewelled = needleSprite(h, dpr);
  const tall = h + NEEDLE_TOP + NEEDLE_FOOT;
  if (!calm && !held) {
    drawTrail(ctx, left, travel, rect.y - 1, h + 2, 1);
    const step = motionOf.speed * 0.026;
    for (let j = 2; j >= 1 && step * travel > 1.5; j--) {
      const back = view.needle - motionOf.dir * step * j;
      const at = back < 0 ? -back : back > 1 ? 2 - back : back;
      ctx.globalAlpha = full * (j === 1 ? 0.34 : 0.15);
      ctx.drawImage(jewelled, left + travel * at - NEEDLE_W / 2, rect.y - NEEDLE_TOP, NEEDLE_W, tall);
    }
  }
  const tint = zone === 'MISS' ? '#BFF3E8' : zone === 'GOOD' ? '#FFD066' : zone === 'PERFECT' ? '#A6FF3D' : '#FFFBD0';
  ctx.globalAlpha = full * (zone === 'MISS' ? 0.55 : 0.9);
  ctx.drawImage(glowSprite(tint), x - 17, cy - h * 1.05, 34, h * 2.1);
  ctx.globalAlpha = full;
  const pop = striking && !calm ? Math.max(0, 1 - age / 0.22) : 0;
  const grow = 1 + pop * 0.22;
  ctx.drawImage(jewelled, x - (NEEDLE_W / 2) * grow, cy - (h / 2 + NEEDLE_TOP) * grow, NEEDLE_W * grow, tall * grow);

  // strike: light beam, shock ring and sparks in the grade's colour
  if (striking && !calm) {
    const k = age / FLASH_SECONDS;
    const px = left + travel * lock.pos;
    const color = lightOf(lock.grade);
    const big = lock.grade === 'JACKPOT' ? 1.6 : lock.grade === 'PERFECT' ? 1.25 : 0.85;
    if (lock.grade !== 'MISS') {
      ctx.globalAlpha = full * PULSE_LIGHT * (1 - k) ** 1.5;
      ctx.drawImage(glowSprite(color), px - 11 * big, cy - 40 * big, 22 * big, 80 * big);
    }
    const out = 1 - (1 - k) ** 3;
    // a dead-centre hit throws a turning starburst out of the sweet spot
    if (lock.grade === 'JACKPOT') {
      ctx.globalAlpha = full * PULSE_LIGHT * (1 - k) ** 2;
      ctx.fillStyle = '#FFF3A8';
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + age * 1.4;
        const len = (30 + 52 * out) * (i % 2 ? 0.62 : 1);
        ctx.moveTo(px, cy);
        ctx.lineTo(px + Math.cos(a - 0.07) * len, cy + Math.sin(a - 0.07) * len);
        ctx.lineTo(px + Math.cos(a + 0.07) * len, cy + Math.sin(a + 0.07) * len);
      }
      ctx.fill();
    }
    ctx.globalAlpha = full * 0.55 * (1 - k);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3 * (1 - k) + 0.5;
    ctx.beginPath();
    ctx.ellipse(px, cy, 8 + 36 * out * big, 12 + 17 * out * big, 0, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = full * 0.7 * Math.min(1, (1 - k) * 2);
    sparks(ctx, px, cy, age, STRIKE_SPARKS[lock.grade], color, 46 * big);
    ctx.globalAlpha = full;
  }

  // sparks rise from the coals of a long streak
  if (!calm && hot > 0.3 && !split) {
    const spark = glowSprite('#FFB347');
    for (let i = Math.round(hot * 7); i > 0; i--) {
      const t = view.time * (0.4 + 0.07 * (i % 4)) + i * 0.37;
      const k = t % 1;
      const px = rect.x + jitter(Math.floor(t) * 13 + i * 5) * w + Math.sin(t * 5 + i) * 3;
      const r = 4.5 * (1 - k * 0.5);
      ctx.globalAlpha = full * hot * Math.sin(Math.PI * k);
      ctx.drawImage(spark, px - r, rect.y - B - k * 26 - r, r * 2, r * 2);
    }
    ctx.globalAlpha = full;
  }

  if (view.feverActive) {
    // lights chasing round the frame
    if (!calm) {
      for (let i = 0; i < 9; i++) {
        const u = (i / 9 + view.time * 0.42) % 1;
        glint(ctx, rect.x + u * w, rect.y - B * 0.55, 4 + 3 * Math.sin(u * TAU * 3));
        glint(ctx, rect.x + (1 - u) * w, rect.y + h + B * 0.55, 4 + 3 * Math.cos(u * TAU * 3));
      }
    }
    const rest = Math.max(0, Math.min(1, view.feverTimeLeft / Math.max(0.01, view.feverDuration)));
    if (rest > 0.01) {
      const lw = (w - 40) * rest;
      const by = rect.y + h + B + 1.6;
      ctx.fillStyle = '#4A1A02';
      capsule(ctx, middle - lw / 2 - 1, by, lw + 2, 6);
      ctx.fill();
      ctx.fillStyle = '#FFC02E';
      capsule(ctx, middle - lw / 2, by + 1, lw, 4);
      ctx.fill();
    }
  }

  ctx.restore();
}

/** Clear of the marker's jewel, which waits at that same end while the pattern is shown. */
const TAG_SCALE = 0.86;

/** The pay figure, hung on the frame at the end away from the green. It jumps when the strike earns it. */
function drawTag(ctx: Ctx, rect: Rect, view: RenderView, pay: number, struck: number, calm: boolean, dpr: number): void {
  const since = view.time - view.geode.spawnedAt;
  const land = view.geode.hitsDone > 0 || calm ? 1 : Math.min(1, Math.max(0, (since - 0.1) / 0.22));
  if (land <= 0) return;
  const pop = struck >= 0 && struck < 0.3 && !calm ? 1 + 0.35 * Math.sin((Math.PI * struck) / 0.3) : 1;
  const scale = (land < 1 ? 1 + 0.5 * (1 - land) : 1) * pop;
  const right = view.zones.second !== null || view.zones.center <= 0.55;
  const inset = (TAG_W * TAG_SCALE) / 2 - 6;
  // twin greens have the room between them, and the figure is for both
  const x = view.zones.second !== null ? rect.x + rect.w / 2 : right ? rect.x + rect.w - inset : rect.x + inset;
  // printed in the end cap; twin greens leave no end free, so there it stays on the frame
  const y = view.zones.second !== null ? rect.y - bezelOf(rect.h) - TAG_H / 2 + 2 : rect.y + rect.h / 2;
  ctx.save();
  ctx.globalAlpha *= land;
  ctx.translate(x, y);
  ctx.scale(scale * TAG_SCALE, scale * TAG_SCALE);
  ctx.drawImage(tagSprite(pay, dpr), -TAG_W / 2, -TAG_H / 2, TAG_W, TAG_H);
  ctx.restore();
}

/** Four-point star of light. */
function glint(ctx: Ctx, x: number, y: number, r: number): void {
  if (r > 0.3) ctx.drawImage(star(), x - r, y - r, r * 2, r * 2);
}

// ------------------------------------------------------------------ dial

let ring: HTMLCanvasElement | null = null;
let ringKey = '';
const captions: Array<{ key: string; canvas: HTMLCanvasElement } | undefined> = [];
const CUT_NAMES = ['First cut', 'Second cut', 'Last cut'];
const CAPTION_W = 212;
const CAPTION_H = 48;
/** One line only, for short screens where two would run under the dock. */
const CAPTION_SHORT = 30;

function ringSprite(R: number, dpr: number): HTMLCanvasElement {
  const key = `${R}|${dpr}`;
  if (!ring || key !== ringKey) {
    ringKey = key;
    const size = (R + DIAL_PAD) * 2;
    ring = makeSprite(size, size, dpr, (ctx) => paintRing(ctx, R), ring ?? undefined);
  }
  return ring;
}

/** What is at stake on this cut, in coins. Repainted only when a cut begins. */
function captionSprite(dpr: number, short: boolean, cut: number, win: number, lose: number): HTMLCanvasElement {
  const key = `${dpr}|${cut}|${win}|${lose}|${typeof document !== 'undefined' && document.fonts?.status}`;
  const i = short ? 1 : 0;
  const had = captions[i];
  if (had && had.key === key) return had.canvas;
  const h = short ? CAPTION_SHORT : CAPTION_H;
  const canvas = makeSprite(CAPTION_W, h, dpr, (ctx) => {
    capsule(ctx, 0, 0, CAPTION_W, h, short ? 14 : 19);
    ctx.fillStyle = brass(ctx, 0, h);
    ctx.fill();
    capsule(ctx, 2.5, 2.5, CAPTION_W - 5, h - 5, short ? 12 : 17);
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0F5F5C');
    bg.addColorStop(1, '#04262A');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = displayFont(short ? 15 : 17);
    ctx.fillStyle = '#7CFFC0';
    ctx.fillText(short ? `Hit the green: ${formatNum(win)}` : cut > 1 ? `${CUT_NAMES[cut - 1] ?? 'Next cut'}: hit the green` : 'Tap on the green', CAPTION_W / 2, short ? h / 2 : 17, CAPTION_W - 16);
    if (short) return;
    ctx.font = bodyFont(13, 900);
    ctx.fillStyle = CREAM;
    ctx.fillText(`Win ${formatNum(win)}  \u00B7  Miss ${formatNum(lose)}`, CAPTION_W / 2, 34, CAPTION_W - 16);
  }, had?.canvas);
  captions[i] = { key, canvas };
  return canvas;
}

/** Short screens draw the ring a little tighter so the caption fits under it and the marker's jewel over it. */
export const dialRadius = (dial: { y: number; r: number }, floor: number, ceiling: number): number => Math.round(Math.min(
  Math.max(dial.r * 0.86, Math.min(dial.r, floor - dial.y - TRACK - CAPTION_SHORT - 14)),
  dial.y - ceiling - TRACK - 16,
));

/** Circular re-cut dial around the geode. Call only when view.recut is set. */
export function drawRecutDial(
  ctx: Ctx, dial: { x: number; y: number; r: number }, view: RenderView, dpr = 2, floor = Infinity, ceiling = -Infinity,
): void {
  const d = view.recut as (Partial<RecutDialState> & NonNullable<RenderView['recut']>) | null;
  if (!d) return;
  const { x, y } = dial;
  const R = dialRadius(dial, floor, ceiling);
  const age = d.t ?? view.phaseTime;
  const result = d.result ?? null;
  const resultT = d.resultT ?? 0;
  const calm = reducedMotion();
  const inside = inArc(d.angle, d.windowStart, d.windowSize);
  const end = d.windowStart + d.windowSize;
  const base = ctx.globalAlpha;
  // once resolved the ring stays as the wheel's frame, and the target and marker leave it
  const alpha = base * (result === null ? Math.min(1, age / 0.15 + 0.2) : 1);
  const marks = result === null ? alpha : alpha * (1 - Math.min(1, Math.max(0, (resultT - 0.35) / 0.3)));
  ctx.save();
  ctx.globalAlpha = alpha;
  // opening spring, and a punch when it resolves
  let scale = 1;
  if (!calm && result === null && age < 0.25) scale = 0.86 + 0.14 * (1 - (1 - age / 0.25) ** 3);
  else if (!calm && result !== null && resultT < 0.22) scale = 1 + 0.06 * Math.sin((Math.PI * resultT) / 0.22);
  if (scale !== 1) {
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.translate(-x, -y);
  }

  // the room steps back: the opened shell behind the ring must not compete with it
  const dim = R * 1.75;
  ctx.globalAlpha = alpha * 0.8;
  ctx.drawImage(backingSprite(), x - dim, y - dim, dim * 2, dim * 2);
  ctx.globalAlpha = alpha;
  const size = (R + DIAL_PAD) * 2;
  ctx.drawImage(ringSprite(R, dpr), x - size / 2, y - size / 2, size, size);

  const arc = (from: number, to: number, width: number, style: string, r = R): void => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(x, y, r, from, to);
    ctx.stroke();
  };

  // the target: a cut emerald band capped with gold
  ctx.globalAlpha = marks;
  const lit = inside && result === null;
  const pulse = calm ? 0.5 : 0.5 + 0.5 * Math.sin(view.time * 5);
  ctx.lineCap = 'round';
  arc(d.windowStart, end, TRACK * 2 + (lit ? 18 : 11), lit ? 'rgba(95,255,176,0.45)' : `rgba(95,255,176,${0.14 + 0.14 * pulse})`);
  ctx.lineCap = 'butt';
  arc(d.windowStart, end, TRACK * 2 + 1, '#1E0C02');
  arc(d.windowStart, end, TRACK * 2 - 1, '#FFD45C');
  arc(d.windowStart + 0.02, end - 0.02, TRACK * 2 - 4, '#0A3A0C');
  arc(d.windowStart + 0.03, end - 0.03, TRACK * 2 - 6, lit ? '#8CFF4A' : '#2CC72C');
  arc(d.windowStart + 0.03, end - 0.03, TRACK, lit ? '#D8FF7A' : '#63EA2C');
  arc(d.windowStart + 0.05, end - 0.05, 3, lit ? '#FFFFFF' : '#E4FF9A', R + TRACK * 0.52);
  for (const a of [d.windowStart, end]) {
    jewel(ctx, x + Math.cos(a) * R, y + Math.sin(a) * R, 6, 6, '#FFFFFF', '#FFE266', '#E58A00');
  }

  // smooth trail: many thin slices of the angle just travelled
  if (result === null && !calm) {
    const sweep = Math.min(0.62, age * 3);
    const n = 14;
    ctx.lineCap = 'butt';
    for (let i = 0; i < n; i++) {
      const k = 1 - i / n;
      arc(d.angle - sweep * ((i + 1) / n), d.angle - sweep * (i / n) + 0.004, 4 + 13 * k, `rgba(255,240,205,${0.6 * k * k})`);
    }
  }
  const cos = Math.cos(d.angle);
  const sin = Math.sin(d.angle);
  const mx = x + cos * R;
  const my = y + sin * R;
  const glow = result === 'miss' ? '#FF6B86' : result === 'win' ? '#FFF09A' : lit ? '#6BFFC0' : '#DFF8F0';
  ctx.drawImage(glowSprite(glow), mx - 26, my - 26, 52, 52);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + cos * (R - TRACK - 6), y + sin * (R - TRACK - 6));
  ctx.lineTo(x + cos * (R + TRACK + 5), y + sin * (R + TRACK + 5));
  ctx.strokeStyle = 'rgba(40,18,4,0.9)';
  ctx.lineWidth = 8.5;
  ctx.stroke();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 4.5;
  ctx.stroke();
  jewel(ctx, x + cos * (R + TRACK + 7), y + sin * (R + TRACK + 7), 7.5, 7.5, '#FFC4B2', '#F2333A', '#9C0A20');

  if (result === null) {
    const remaining = RECUT_TIMEOUT - age;
    if (remaining < 3) countdown(ctx, x, y, R - TRACK - 5.5, Math.max(0.001, remaining / 3));
    const want = y + R + TRACK + 34;
    const short = want + CAPTION_H / 2 > floor;
    const h = short ? CAPTION_SHORT : CAPTION_H;
    const cy = Math.min(short ? y + R + TRACK + h / 2 + 9 : want, floor - h / 2 - 1);
    ctx.drawImage(captionSprite(dpr, short, view.recutStage?.cut ?? 1, view.recutStage?.win ?? 0, view.recutStage?.lose ?? 0), x - CAPTION_W / 2, cy - h / 2, CAPTION_W, h);
  } else if (!calm && resultT < 0.6) {
    const p = resultT / 0.6;
    const win = result === 'win';
    ctx.globalAlpha = base * (1 - p);
    ctx.strokeStyle = win ? '#FFE680' : '#FF8095';
    ctx.lineWidth = 10 * (1 - p) + 1;
    ctx.beginPath();
    ctx.arc(x, y, R + 36 * (1 - (1 - p) ** 3), 0, TAU);
    ctx.stroke();
    if (win) {
      sparks(ctx, mx, my, resultT * 0.75, 18, '#FFD84A', 80);
      for (let i = 0; i < 8; i++) {
        const a = d.windowStart + (i / 7) * d.windowSize;
        glint(ctx, x + Math.cos(a) * (R + 14 * p), y + Math.sin(a) * (R + 14 * p), 11 * Math.sin(Math.PI * p));
      }
    }
  }
  ctx.restore();
  ctx.globalAlpha = base;
}

/** The thin countdown shown when an ignored dial is about to give up. */
function countdown(ctx: Ctx, x: number, y: number, r: number, left: number): void {
  ctx.strokeStyle = '#FF9A4A';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * left);
  ctx.stroke();
}
