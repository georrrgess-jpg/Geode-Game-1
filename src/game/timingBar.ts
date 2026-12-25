/**
 * The sweep meter and the re-cut dial. Owned by the STAGE agent.
 * A jewelled gold meter: amber, jade and white-gold bands in a deep teal channel, and a coral pointer
 * with a soft trail. Static art is cached offscreen, so a frame is a few sprite blits.
 */
import { backingSprite, coinSprite, glowSprite } from '../render/fxSprites';
import { bodyFont, CREAM, displayFont, formatNum } from '../shared/theme';
import type { HitGrade, RenderView, Zones } from '../shared/types';
import { gradeForNeedle, RECUT_TIMEOUT } from './balance';
import { PATTERN_PAY, patternPay } from './pattern';
import { inArc, TAU, type RecutDialState } from './dialState';

type Ctx = CanvasRenderingContext2D;
type Rect = { x: number; y: number; w: number; h: number };

/** Band colours. Grade words elsewhere use the same ones, so colour teaches the meter. */
export const GRADE_COLOR: Record<HitGrade, string> = {
  MISS: '#D2C4AE',
  GOOD: '#F2AC38',
  PERFECT: '#6BEA2E',
  JACKPOT: '#FFD84A',
};

/** Space between the meter's end and the travel of the marker. */
const EDGE = 9;
const PAD = 20; // sprite bleed for shadow, bezel and gems
const BEZEL = 5; // gold frame around the channel
const FLASH_SECONDS = 0.55;
const GHOST_SECONDS = 0.5;
/** The soft trail covers where the marker was over this long. */
const TRAIL_SECONDS = 0.18;

let motionQuery: MediaQueryList | null | undefined;
function reducedMotion(): boolean {
  if (motionQuery === undefined) {
    motionQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  }
  return motionQuery?.matches ?? false;
}

function capsule(ctx: Ctx, x: number, y: number, w: number, h: number, r = h / 2): void {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}

function diamond(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x - w, y);
  ctx.closePath();
}

/** A faceted jewel in a gold claw: the meter's studs. */
function jewel(ctx: Ctx, x: number, y: number, w: number, h: number, light: string, base: string, deep: string): void {
  diamond(ctx, x, y, w + 2, h + 2);
  ctx.fillStyle = '#5A2F06';
  ctx.fill();
  diamond(ctx, x, y, w + 1, h + 1);
  ctx.fillStyle = '#FFD567';
  ctx.fill();
  const facet = (pts: Array<[number, number]>, fill: string): void => {
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i ? ctx.lineTo(x + px * w, y + py * h) : ctx.moveTo(x + px * w, y + py * h)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  facet([[0, -0.78], [-0.78, 0], [0, 0]], light);
  facet([[0, -0.78], [0.78, 0], [0, 0]], base);
  facet([[-0.78, 0], [0, 0.78], [0, 0]], base);
  facet([[0.78, 0], [0, 0.78], [0, 0]], deep);
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(x - w * 0.24, y - h * 0.24, Math.max(0.7, w * 0.14), 0, TAU);
  ctx.fill();
}

function gold(ctx: Ctx, y0: number, y1: number, hot: boolean): CanvasGradient {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, '#FFF8C9');
  g.addColorStop(0.22, hot ? '#FFC53D' : '#FFD45C');
  g.addColorStop(0.55, hot ? '#E0620C' : '#C9810F');
  g.addColorStop(0.8, hot ? '#FFA62B' : '#F2B233');
  g.addColorStop(1, hot ? '#8A2E05' : '#7A4706');
  return g;
}

function makeSprite(w: number, h: number, dpr: number, paint: (ctx: Ctx) => void, into?: HTMLCanvasElement) {
  const c = into ?? document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w * dpr));
  c.height = Math.max(1, Math.ceil(h * dpr));
  const ctx = c.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  paint(ctx);
  return c;
}

// ------------------------------------------------------------------ meter sprite

let pill: HTMLCanvasElement | null = null;
const pillKey = { w: 0, h: 0, dpr: 0, fever: false };

/** The empty meter. The greens are pieces of their own, laid on it wherever the rock's pattern puts them. */
function paintPill(ctx: Ctx, w: number, h: number, fever: boolean): void {
  const x = PAD;
  const y = PAD;
  const B = BEZEL;

  // soft drop shadow (cheap passes, no blur)
  for (const [grow, dy, a] of [[8, 6, 0.14], [4, 5, 0.2], [1, 3, 0.3]] as const) {
    ctx.fillStyle = `rgba(34,14,2,${a})`;
    capsule(ctx, x - B - grow, y - B + dy, w + (B + grow) * 2, h + B * 2 + grow / 2);
    ctx.fill();
  }
  if (fever) {
    for (const [lw, a] of [[12, 0.18], [6, 0.35]] as const) {
      ctx.strokeStyle = `rgba(255,150,30,${a})`;
      ctx.lineWidth = lw;
      capsule(ctx, x - B, y - B, w + B * 2, h + B * 2);
      ctx.stroke();
    }
  }

  // gold bezel
  capsule(ctx, x - B - 1.5, y - B - 1.5, w + B * 2 + 3, h + B * 2 + 3);
  ctx.fillStyle = '#3A1C04';
  ctx.fill();
  capsule(ctx, x - B, y - B, w + B * 2, h + B * 2);
  ctx.fillStyle = gold(ctx, y - B, y + h + B, fever);
  ctx.fill();

  // deep glass channel
  capsule(ctx, x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = '#2A0F12';
  ctx.fill();
  const body = ctx.createLinearGradient(0, y, 0, y + h);
  body.addColorStop(0, '#02171A');
  body.addColorStop(0.55, '#063338');
  body.addColorStop(1, '#0D5754');
  ctx.fillStyle = body;
  capsule(ctx, x, y, w, h);
  ctx.fill();

  ctx.save();
  capsule(ctx, x, y, w, h);
  ctx.clip();

  // glass: inner shadow under the bezel, then a bright gloss across the top
  const inner = ctx.createLinearGradient(0, y, 0, y + 6);
  inner.addColorStop(0, 'rgba(2,16,18,0.55)');
  inner.addColorStop(1, 'rgba(2,16,18,0)');
  ctx.fillStyle = inner;
  ctx.fillRect(x, y, w, 6);
  const gloss = ctx.createLinearGradient(0, y + 2, 0, y + h * 0.48);
  gloss.addColorStop(0, 'rgba(255,255,255,0.42)');
  gloss.addColorStop(1, 'rgba(255,255,255,0.05)');
  ctx.fillStyle = gloss;
  capsule(ctx, x + 6, y + 2.5, w - 12, h * 0.34);
  ctx.fill();
  ctx.restore();

  // bezel shine
  ctx.strokeStyle = 'rgba(255,255,240,0.75)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 4, y - B + 1.4);
  ctx.lineTo(x + w - 4, y - B + 1.4);
  ctx.stroke();

  // jewelled end caps
  jewel(ctx, x - B - 0.5, y + h / 2, 6, 8.5, '#B4FFF0', '#1FC0AA', '#07625A');
  jewel(ctx, x + w + B + 0.5, y + h / 2, 6, 8.5, '#B4FFF0', '#1FC0AA', '#07625A');
}

/** GOOD: a capsule of amber enamel as wide as its zone, glossed like the glass it lies under. */
function paintBand(ctx: Ctx, w: number, h: number): void {
  const bh = h - 6;
  const g = ctx.createLinearGradient(0, 3, 0, 3 + bh);
  ['#FFE79A', '#FFB62C', '#EE7A0A', '#FFA424'].forEach((c, i) => g.addColorStop(i / 3, c));
  ctx.fillStyle = g;
  capsule(ctx, 0, 3, w, bh);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,244,190,0.75)';
  ctx.lineWidth = 1;
  capsule(ctx, 0.5, 3.5, w - 1, bh - 1);
  ctx.stroke();
  const gloss = ctx.createLinearGradient(0, 3, 0, h * 0.48);
  gloss.addColorStop(0, 'rgba(255,255,255,0.4)');
  gloss.addColorStop(1, 'rgba(255,255,255,0.05)');
  ctx.fillStyle = gloss;
  capsule(ctx, 4, 4, Math.max(0, w - 8), h * 0.3);
  ctx.fill();
}

/** How far the Perfect window stands proud of the channel, above and below. */
const PROUD = 4;

/**
 * PERFECT is a raised window of vivid green in a gold mount, taller than the rest of the meter, so
 * the place to hit reads at a glance. Its width is the zone's own: nothing here changes the odds.
 */
function perfectWindow(ctx: Ctx, mid: number, y: number, h: number, z: Zones, travel: number): void {
  const hw = Math.min(0.5, Math.max(0, z.perfectHalf)) * travel;
  const top = y - PROUD;
  const tall = h + PROUD * 2;
  ctx.fillStyle = '#241004';
  capsule(ctx, mid - hw - 3.5, top - 2.5, hw * 2 + 7, tall + 5, 8);
  ctx.fill();
  ctx.fillStyle = gold(ctx, top, top + tall, false);
  capsule(ctx, mid - hw - 2, top - 1, hw * 2 + 4, tall + 2, 7);
  ctx.fill();
  const green = ctx.createLinearGradient(0, top + 1, 0, top + tall - 1);
  green.addColorStop(0, '#D9FF5C');
  green.addColorStop(0.3, '#63EA1E');
  green.addColorStop(0.72, '#12A81B');
  green.addColorStop(1, '#3FD12A');
  ctx.fillStyle = green;
  capsule(ctx, mid - hw, top + 1, hw * 2, tall - 2, 5);
  ctx.fill();
  // one thin glint along the top: any more would pale the green
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  capsule(ctx, mid - hw + 3, top + 3, Math.max(0, hw * 2 - 6), 2.2);
  ctx.fill();

  // JACKPOT: the sweet spot, a narrow bar of gold at the heart of the green
  const jw = Math.max(7, z.jackpotHalf * travel * 2);
  ctx.fillStyle = '#5A3300';
  ctx.fillRect(mid - jw / 2 - 1.5, top + 1, jw + 3, tall - 2);
  const core = ctx.createLinearGradient(mid - jw / 2, 0, mid + jw / 2, 0);
  core.addColorStop(0, '#FFB400');
  core.addColorStop(0.5, '#FFF3A0');
  core.addColorStop(1, '#FFB400');
  ctx.fillStyle = core;
  ctx.fillRect(mid - jw / 2, top + 1, jw, tall - 2);
}

function pillSprite(w: number, h: number, dpr: number, fever: boolean): HTMLCanvasElement {
  const k = pillKey;
  if (!pill || k.w !== w || k.h !== h || k.dpr !== dpr || k.fever !== fever) {
    k.w = w;
    k.h = h;
    k.dpr = dpr;
    k.fever = fever;
    pill = makeSprite(w + PAD * 2, h + PAD * 2, dpr, (ctx) => paintPill(ctx, w, h, fever), pill ?? undefined);
  }
  return pill;
}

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
}
const newBlock = (): Block => ({
  travel: 0, h: 0, dpr: 0, z: { center: 0, second: null, jackpotHalf: 0, perfectHalf: 0, goodHalf: 0 },
  bandW: 0, windowW: 0, band: undefined, window: undefined,
});
/** Twin greens are narrower: two sets, so a twin rock and the next plain one never repaint each other's. */
const blocks = [newBlock(), newBlock()] as const;
const WINDOW_PAD = 5; // gold mount and dark rim round the window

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
  b.window = makeSprite(b.windowW + WINDOW_PAD * 2, h + (PROUD + WINDOW_PAD) * 2, dpr, (ctx) =>
    perfectWindow(ctx, b.windowW / 2 + WINDOW_PAD, PROUD + WINDOW_PAD, h, b.z, travel), b.window);
  return b;
}

/** Lay one green on the meter with its middle at `cx`. */
function drawBlock(ctx: Ctx, b: Block, rect: Rect, cx: number, narrow: number): void {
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
  if (over) ctx.restore();
  const ww = (b.windowW + WINDOW_PAD * 2) * narrow;
  ctx.drawImage(b.window!, cx - ww / 2, y - PROUD - WINDOW_PAD, ww, h + (PROUD + WINDOW_PAD) * 2);
}

const ARROW_W = 11;
const ARROW_H = 14;
let arrow: HTMLCanvasElement | null = null;
/** A fat cream arrowhead pointing right: this green will not keep still. */
function arrowSprite(dpr: number): HTMLCanvasElement {
  arrow ??= makeSprite(ARROW_W, ARROW_H, Math.max(2, dpr), (ctx) => {
    ctx.beginPath();
    ctx.moveTo(2.5, 2.5);
    ctx.lineTo(ARROW_W - 2, ARROW_H / 2);
    ctx.lineTo(2.5, ARROW_H - 2.5);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#4A1E02';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#FFFBE6';
    ctx.fill();
  });
  return arrow;
}

/** Arrows on both sides of the window: outwards for one that slides, inwards for one that closes. */
function drawArrows(ctx: Ctx, cx: number, cy: number, half: number, inward: boolean, bob: number, dpr: number): void {
  const img = arrowSprite(dpr);
  for (let side = -1; side <= 1; side += 2) {
    ctx.save();
    ctx.translate(cx + side * (half + 11 + bob), cy);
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

const TAG_H = 22;
const TAG_W = 62;
const tags = new Map<number, HTMLCanvasElement>();
/** What the harder pattern pays, on a brass-rimmed plate. One per figure, painted when first needed. */
function tagSprite(pay: number, dpr: number): HTMLCanvasElement {
  let t = tags.get(pay);
  if (!t) {
    t = makeSprite(TAG_W, TAG_H, Math.max(2, dpr), (ctx) => {
      capsule(ctx, 0.5, 0.5, TAG_W - 1, TAG_H - 1, 8);
      ctx.fillStyle = '#3A1C04';
      ctx.fill();
      capsule(ctx, 1.5, 1.5, TAG_W - 3, TAG_H - 3, 7);
      ctx.fillStyle = gold(ctx, 0, TAG_H, false);
      ctx.fill();
      capsule(ctx, 3.5, 3.5, TAG_W - 7, TAG_H - 7, 5);
      ctx.fillStyle = '#4A1608';
      ctx.fill();
      ctx.drawImage(coinSprite(), 5.5, 4, 14, 14);
      ctx.font = displayFont(14);
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FFE98A';
      ctx.fillText(`x${pay}`, 38, TAG_H / 2 + 0.5);
    });
    tags.set(pay, t);
  }
  return t;
}

// ------------------------------------------------------------------ needle and trail

const NEEDLE_W = 26;
/** How far the needle stands above and below the meter. */
const NEEDLE_TOP = 19;
const NEEDLE_FOOT = 8;
let needle: HTMLCanvasElement | null = null;
let needleKey = '';

/**
 * One big coral-red pointer riding above the meter on a cream stem. Its colour and lopsided
 * shape appear nowhere else on the bar, so the eye never loses the moving part.
 */
function needleSprite(h: number, dpr: number): HTMLCanvasElement {
  const key = `${h}|${dpr}`;
  if (!needle || key !== needleKey) {
    needleKey = key;
    const H = h + NEEDLE_TOP + NEEDLE_FOOT;
    needle = makeSprite(NEEDLE_W, H, dpr, (ctx) => {
      const c = NEEDLE_W / 2;
      ctx.lineJoin = 'round';
      // stem, with a round foot
      ctx.fillStyle = '#2A0904';
      capsule(ctx, c - 4.5, 12, 9, H - 13);
      ctx.fill();
      ctx.fillStyle = '#FFFBEF';
      capsule(ctx, c - 2.5, 14, 5, H - 17);
      ctx.fill();
      // head: a rounded arrow pointing down at the bar
      const head = (): void => {
        ctx.beginPath();
        ctx.moveTo(c, NEEDLE_TOP + 5);
        ctx.lineTo(c - 9.5, 10);
        ctx.arcTo(c - 12, 2, c, 2, 6);
        ctx.arcTo(c + 12, 2, c + 9.5, 10, 6);
        ctx.lineTo(c + 9.5, 10);
        ctx.closePath();
      };
      head();
      ctx.strokeStyle = '#2A0904';
      ctx.lineWidth = 4;
      ctx.stroke();
      const g = ctx.createLinearGradient(0, 2, 0, NEEDLE_TOP + 5);
      g.addColorStop(0, '#FF9C86');
      g.addColorStop(0.45, '#F5362B');
      g.addColorStop(1, '#A80A18');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      capsule(ctx, c - 6, 4.5, 12, 3);
      ctx.fill();
    }, needle ?? undefined);
  }
  return needle;
}

/** A comet tail: solid and full height at the left, thinning to nothing at the right. */
let trail: HTMLCanvasElement | null = null;
function trailSprite(): HTMLCanvasElement {
  if (!trail) {
    trail = makeSprite(64, 32, 1, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 64, 0);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.4, 'rgba(255,240,200,0.55)');
      g.addColorStop(1, 'rgba(255,224,160,0)');
      ctx.fillStyle = g;
      // two nested wedges give a soft edge without a blur
      for (const [half, a] of [[14, 0.45], [9, 0.6], [4.5, 0.8]] as const) {
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.moveTo(0, 16 - half);
        ctx.quadraticCurveTo(24, 16 - half * 0.45, 64, 15);
        ctx.lineTo(64, 17);
        ctx.quadraticCurveTo(24, 16 + half * 0.45, 0, 16 + half);
        ctx.closePath();
        ctx.fill();
      }
    });
  }
  return trail;
}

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
    const sx = (64 * a) / len;
    const sw = Math.max(0.5, (64 * (b - a)) / len);
    ctx.save();
    ctx.translate(x0, y);
    ctx.scale(-dir, 1); // the sprite's solid end sits at `from`, nearest the head
    ctx.drawImage(img, sx, 0, sw, 32, 0, 0, w, h);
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

// ------------------------------------------------------------------ meter

const STRIKE_SPARKS: Record<HitGrade, number> = { MISS: 0, GOOD: 8, PERFECT: 14, JACKPOT: 22 };

/** The sweep meter inside rect. No words: the grade is announced once, by the stage. */
export function drawTimingBar(ctx: Ctx, rect: Rect, view: RenderView, dpr = 2): void {
  const { w, h } = rect;
  if (w <= 0 || h <= 0) return;
  trackLock(view);
  trackMotion(view);
  const calm = reducedMotion();
  const z = view.zones;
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

  // the whole meter punches on a strike and shudders on a miss
  if (striking && !calm && age < 0.24) {
    const k = age / 0.24;
    const force = lock.grade === 'JACKPOT' ? 1.5 : lock.grade === 'PERFECT' ? 1 : 0.55;
    const punch = Math.sin(Math.PI * k) * (1 - k * 0.5) * force;
    ctx.translate(middle + (lock.grade === 'MISS' ? Math.sin(age * 90) * 4 * (1 - k) : 0), cy);
    ctx.scale(1 + 0.025 * punch, 1 + 0.16 * punch);
    ctx.translate(-middle, -cy);
  }

  ctx.drawImage(pillSprite(w, h, dpr, view.feverActive), rect.x - PAD, rect.y - PAD, w + PAD * 2, h + PAD * 2);
  const rock = view.geode;
  const closing = rock.pattern === 'shrink' && rock.hitsDone >= rock.hitsNeeded - 1;
  const block = blockFor(travel, h, dpr, z, closing);
  drawBlock(ctx, block, rect, left + travel * z.center, z.perfectHalf / block.z.perfectHalf);
  if (twin) drawBlock(ctx, block, rect, left + travel * twin.center, 1);
  if (!split && (closing || rock.pattern === 'drift')) {
    const bob = calm || held ? 0 : 1.6 * Math.sin(view.time * 6);
    drawArrows(ctx, left + travel * z.center, cy, z.perfectHalf * travel, closing, bob, dpr);
  }
  if (view.phase === 'IDLE' && view.time - rock.spawnedAt > 1) warm(travel, h, dpr, z);
  const pay = patternPay(rock);
  if (pay > 1 && !split) drawTag(ctx, rect, view, pay, striking && lock.grade !== 'MISS' ? age : -1, calm, dpr);

  // what a tap right now would earn, shown as the colour of the marker's light
  const zone = gradeForNeedle(view.needle, z);
  // the band the marker is over lights up, so the reward of a tap reads at a glance
  if (!held && zone === 'GOOD') {
    // an outline on each side of the Perfect window, which keeps its own colour
    const good = z.goodHalf * travel;
    const window = z.perfectHalf * travel + 4;
    ctx.save();
    ctx.beginPath();
    const foot = Math.max(rect.x + 2, mid - good - 2);
    ctx.rect(foot, rect.y, mid - window - foot, h);
    ctx.rect(mid + window, rect.y, Math.min(rect.x + w - 2, mid + good + 2) - mid - window, h);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255,250,214,0.95)';
    ctx.lineWidth = 2;
    capsule(ctx, mid - good, rect.y + 3, good * 2, h - 6);
    ctx.stroke();
    ctx.restore();
  } else if (!held && zone !== 'MISS') {
    const hw = z.perfectHalf * travel;
    for (const [grow, width, alpha] of [[5.5, 2.5, 1], [8.5, 4, 0.4]] as const) {
      ctx.globalAlpha = full * alpha;
      ctx.strokeStyle = zone === 'JACKPOT' ? '#FFF6B0' : '#C8FF5A';
      ctx.lineWidth = width;
      capsule(ctx, mid - hw - grow, rect.y - PROUD - grow, (hw + grow) * 2, h + (PROUD + grow) * 2, 8 + grow);
      ctx.stroke();
    }
    ctx.globalAlpha = full;
  }
  // smooth swell of the sweet spot as the marker closes on it
  const d = (view.needle - centre) / Math.max(0.01, z.jackpotHalf * 2.6);
  const near = held ? 0 : Math.exp(-d * d);
  if (near > 0.02) {
    const gr = h * (1.15 + (calm ? 0 : near * 0.45));
    ctx.globalAlpha = full * near * 0.4;
    ctx.drawImage(glowSprite('#FFF09A'), mid - gr * 0.7, cy - gr, gr * 1.4, gr * 2);
    ctx.globalAlpha = full;
  }
  // a glint that now and then crosses the sweet spot
  if (!calm && !held) {
    const g = (view.time % 1.7) / 0.5;
    if (g < 1) {
      const r = 6.5 * Math.sin(Math.PI * g);
      glint(ctx, mid + 4, cy - h * 0.22, r);
    }
  }

  // band flash
  if (striking) {
    const k = age / FLASH_SECONDS;
    const fade = (1 - k) ** 2;
    const half =
      lock.grade === 'JACKPOT' ? Math.max(z.jackpotHalf, 0.03)
        : lock.grade === 'PERFECT' ? z.perfectHalf
          : lock.grade === 'GOOD' ? z.goodHalf : 0.5;
    ctx.globalAlpha = full * fade * (lock.grade === 'MISS' ? 0.4 : 0.85);
    ctx.fillStyle = lock.grade === 'MISS' ? '#FF4F6E' : lock.grade === 'PERFECT' ? '#F2FF8A' : '#FFFFFF';
    const hw = half * travel + (lock.grade === 'MISS' ? EDGE - 2 : 0);
    const from = lock.grade === 'MISS' ? middle - hw : Math.max(rect.x + 2, mid - hw);
    const to = lock.grade === 'MISS' ? middle + hw : Math.min(rect.x + w - 2, mid + hw);
    capsule(ctx, from, rect.y + 1, to - from, h - 2, 6);
    ctx.fill();
    ctx.globalAlpha = full;
  }

  // ghost of the last strike, once the needle is moving again (Mega-Geode)
  if (locked && lock.releasedAt !== null) {
    const k = Math.min(1, (view.time - lock.releasedAt) / GHOST_SECONDS);
    ctx.globalAlpha = full * 0.55 * (1 - k);
    ctx.fillStyle = GRADE_COLOR[lock.grade];
    capsule(ctx, left + travel * lock.pos - 3, rect.y - 4, 6, h + 8);
    ctx.fill();
    ctx.globalAlpha = full;
  }

  // the marker: trail, light, needle
  const x = left + travel * view.needle;
  if (!calm && !held) drawTrail(ctx, left, travel, rect.y - 1, h + 2, 1);
  const tint = zone === 'MISS' ? '#BFF3E8' : zone === 'GOOD' ? '#FFD066' : zone === 'PERFECT' ? '#A6FF3D' : '#FFFBD0';
  ctx.globalAlpha = full * (zone === 'MISS' ? 0.55 : 0.9);
  ctx.drawImage(glowSprite(tint), x - 17, cy - h * 1.05, 34, h * 2.1);
  ctx.globalAlpha = full;
  const pop = striking && !calm ? Math.max(0, 1 - age / 0.22) : 0;
  const grow = 1 + pop * 0.22;
  const nw = NEEDLE_W * grow;
  const nh = (h + NEEDLE_TOP + NEEDLE_FOOT) * grow;
  ctx.drawImage(needleSprite(h, dpr), x - nw / 2, cy - (h / 2 + NEEDLE_TOP) * grow, nw, nh);

  // strike: light beam, shock ring and sparks in the grade's colour
  if (striking && !calm) {
    const k = age / FLASH_SECONDS;
    const px = left + travel * lock.pos;
    const color = lock.grade === 'MISS' ? '#FF6B86' : GRADE_COLOR[lock.grade];
    const big = lock.grade === 'JACKPOT' ? 1.6 : lock.grade === 'PERFECT' ? 1.25 : 0.85;
    if (lock.grade !== 'MISS') {
      ctx.globalAlpha = full * (1 - k) ** 1.5;
      ctx.drawImage(glowSprite(color), px - 11 * big, cy - 62 * big, 22 * big, 124 * big);
      ctx.drawImage(glowSprite('#FFFFFF'), px - 26 * big, cy - 20 * big, 52 * big, 40 * big);
    }
    const grow = 1 - (1 - k) ** 3;
    // a dead-centre hit throws a turning starburst out of the sweet spot
    if (lock.grade === 'JACKPOT') {
      ctx.globalAlpha = full * (1 - k) ** 2;
      ctx.fillStyle = '#FFF3A8';
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + age * 1.4;
        const len = (30 + 52 * grow) * (i % 2 ? 0.62 : 1);
        ctx.moveTo(px, cy);
        ctx.lineTo(px + Math.cos(a - 0.07) * len, cy + Math.sin(a - 0.07) * len);
        ctx.lineTo(px + Math.cos(a + 0.07) * len, cy + Math.sin(a + 0.07) * len);
      }
      ctx.fill();
    }
    ctx.globalAlpha = full * (1 - k);
    ctx.strokeStyle = color;
    ctx.lineWidth = 4 * (1 - k) + 0.5;
    ctx.beginPath();
    ctx.ellipse(px, cy, 8 + 36 * grow * big, 12 + 17 * grow * big, 0, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = full * Math.min(1, (1 - k) * 2);
    sparks(ctx, px, cy, age, STRIKE_SPARKS[lock.grade], color, 46 * big);
    ctx.globalAlpha = full;
  }

  if (view.feverActive) {
    // lights chasing round the gold frame
    if (!calm) {
      for (let i = 0; i < 9; i++) {
        const u = (i / 9 + view.time * 0.42) % 1;
        glint(ctx, rect.x + u * w, rect.y - BEZEL + 1, 3.5 + 2.5 * Math.sin(u * TAU * 3));
        glint(ctx, rect.x + (1 - u) * w, rect.y + h + BEZEL - 1, 3.5 + 2.5 * Math.cos(u * TAU * 3));
      }
    }
    const rest = Math.max(0, Math.min(1, view.feverTimeLeft / Math.max(0.01, view.feverDuration)));
    if (rest > 0.01) {
      const lw = (w - 40) * rest;
      ctx.fillStyle = '#4A1A02';
      capsule(ctx, middle - lw / 2 - 1, rect.y + h + 7, lw + 2, 6);
      ctx.fill();
      ctx.fillStyle = '#FFC02E';
      capsule(ctx, middle - lw / 2, rect.y + h + 8, lw, 4);
      ctx.fill();
    }
  }

  // blows landed on a Mega-Geode
  const g = view.geode;
  if (g.isMega && !split) {
    // under the meter; above its left end while the fever countdown has that strip
    const y = view.feverActive ? rect.y - 15 : rect.y + h + (h <= 20 ? 9 : 11);
    for (let i = 0; i < g.hitsNeeded; i++) {
      const px = view.feverActive ? rect.x + 12 + i * 17 : middle + (i - (g.hitsNeeded - 1) / 2) * 19;
      if (i < g.hitsDone) jewel(ctx, px, y, 5.5, 6, '#FFFFFF', '#FFD84A', '#D98200');
      else jewel(ctx, px, y, 5.5, 6, '#6FB8AE', '#23706A', '#0B3F3C');
    }
  }
  ctx.restore();
}

/** Clear of the marker's jewel, which waits at that same end while the pattern is shown. */
const TAG_INSET = 24;

/** The pay figure, hung on the frame at the end away from the green. It jumps when the strike earns it. */
function drawTag(ctx: Ctx, rect: Rect, view: RenderView, pay: number, struck: number, calm: boolean, dpr: number): void {
  const since = view.time - view.geode.spawnedAt;
  const land = view.geode.hitsDone > 0 || calm ? 1 : Math.min(1, Math.max(0, (since - 0.1) / 0.22));
  if (land <= 0) return;
  const pop = struck >= 0 && struck < 0.3 && !calm ? 1 + 0.35 * Math.sin((Math.PI * struck) / 0.3) : 1;
  const scale = (land < 1 ? 1 + 0.5 * (1 - land) : 1) * pop;
  const right = view.zones.second !== null || view.zones.center <= 0.55;
  // a Mega's marker never waits, and its pips need the room further in
  const inset = TAG_W / 2 + (view.geode.pattern === 'shrink' ? -8 : TAG_INSET);
  const x = right ? rect.x + rect.w - inset : rect.x + inset;
  const y = rect.y - BEZEL - TAG_H / 2 + 1;
  ctx.save();
  ctx.globalAlpha *= land;
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.drawImage(tagSprite(pay, dpr), -TAG_W / 2, -TAG_H / 2, TAG_W, TAG_H);
  ctx.restore();
}

/** Four-point star of light. */
function glint(ctx: Ctx, x: number, y: number, r: number): void {
  if (r <= 0.3) return;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}

// ------------------------------------------------------------------ dial

const DIAL_PAD = 30;
const TRACK = 12; // half thickness of the ring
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
    ring = makeSprite(size, size, dpr, (ctx) => {
      const c = R + DIAL_PAD;
      const circle = (r: number, dy: number, width: number, style: string | CanvasGradient): void => {
        ctx.strokeStyle = style;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.arc(c, c + dy, r, 0, TAU);
        ctx.stroke();
      };
      circle(R, 5, TRACK * 2 + 14, 'rgba(34,14,2,0.22)');
      circle(R, 3, TRACK * 2 + 10, 'rgba(34,14,2,0.3)');
      circle(R, 0, TRACK * 2 + 11, '#3A1C04');
      circle(R, 0, TRACK * 2 + 8, gold(ctx, c - R - TRACK - 4, c + R + TRACK + 4, false));
      circle(R, 0, TRACK * 2 - 1, '#2A0F12');
      circle(R, 0, TRACK * 2 - 3, '#063A3E');
      circle(R + 3, 0, 4, 'rgba(80,230,205,0.22)');
      // glass gloss along the top of the ring
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(c, c, R + TRACK * 0.42, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      circle(R - TRACK - 2.6, 0, 1, 'rgba(255,255,240,0.7)');
      // jewels set around the frame
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + Math.PI / 8;
        jewel(ctx, c + Math.cos(a) * (R + TRACK + 3), c + Math.sin(a) * (R + TRACK + 3), 3.6, 4.4, '#FF9DB4', '#F0285A', '#8E0A32');
      }
    }, ring ?? undefined);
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
    ctx.fillStyle = gold(ctx, 0, h, false);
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
  arc(d.windowStart, end, TRACK * 2 - 3, '#06492B');
  arc(d.windowStart, end, TRACK * 2 - 6, lit ? '#5CFFB0' : '#12C877');
  arc(d.windowStart, end, 5, lit ? '#E8FFF4' : '#8CFFC6', R + TRACK * 0.35);
  for (const a of [d.windowStart, end]) {
    jewel(ctx, x + Math.cos(a) * R, y + Math.sin(a) * R, 5.5, 5.5, '#FFFFFF', '#FFE266', '#E58A00');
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
  jewel(ctx, x + cos * (R + TRACK + 7), y + sin * (R + TRACK + 7), 6.5, 6.5, '#FFFFFF', '#B4FFF0', '#139C8C');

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
