/**
 * The sweep meter and the re-cut dial. Owned by the STAGE agent.
 * One dark pill, three bands, one white marker. All static art is cached offscreen,
 * so a frame is a sprite blit plus a glow and a capsule.
 */
import { glowSprite } from '../render/fxSprites';
import { bodyFont, CREAM, displayFont, INK } from '../shared/theme';
import type { HitGrade, RenderView, Zones } from '../shared/types';
import { RECUT_FAIL_MULT, RECUT_TIMEOUT, RECUT_WIN_MULT } from './balance';
import { inArc, TAU, type RecutDialState } from './dialState';

type Ctx = CanvasRenderingContext2D;
type Rect = { x: number; y: number; w: number; h: number };

/** Band colours. Grade words elsewhere use the same ones, so colour teaches the meter. */
export const GRADE_COLOR: Record<HitGrade, string> = {
  MISS: '#B9B2D0',
  GOOD: '#F2AC38',
  PERFECT: '#2FD584',
  JACKPOT: '#FFD84A',
};

/** Space between the pill's end and the travel of the marker. */
const EDGE = 9;
const PAD = 16; // sprite bleed for shadow and glow
const FLASH_SECONDS = 0.38;
const GHOST_SECONDS = 0.5;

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

function makeSprite(w: number, h: number, dpr: number, paint: (ctx: Ctx) => void, into?: HTMLCanvasElement) {
  const c = into ?? document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w * dpr));
  c.height = Math.max(1, Math.ceil(h * dpr));
  const ctx = c.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  paint(ctx);
  return c;
}

// ------------------------------------------------------------------ pill sprite

let pill: HTMLCanvasElement | null = null;
const pillKey = { w: 0, h: 0, dpr: 0, j: 0, p: 0, g: 0, fever: false };

function paintPill(ctx: Ctx, w: number, h: number, z: Zones, fever: boolean): void {
  const x = PAD;
  const y = PAD;
  const travel = w - EDGE * 2;
  const mid = x + w / 2;

  // soft shadow (two cheap passes, no blur)
  ctx.fillStyle = 'rgba(12,8,20,0.22)';
  capsule(ctx, x - 3, y + 1, w + 6, h + 7);
  ctx.fill();
  ctx.fillStyle = 'rgba(12,8,20,0.28)';
  capsule(ctx, x - 1, y + 2, w + 2, h + 3);
  ctx.fill();
  if (fever) {
    ctx.strokeStyle = 'rgba(255,190,40,0.35)';
    ctx.lineWidth = 9;
    capsule(ctx, x, y, w, h);
    ctx.stroke();
  }

  const body = ctx.createLinearGradient(0, y, 0, y + h);
  body.addColorStop(0, '#1B1629');
  body.addColorStop(1, '#2E2745');
  ctx.fillStyle = body;
  capsule(ctx, x, y, w, h);
  ctx.fill();
  ctx.strokeStyle = fever ? '#FFC83A' : INK;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,244,220,0.16)';
  ctx.lineWidth = 1;
  capsule(ctx, x + 1.5, y + 1.5, w - 3, h - 3);
  ctx.stroke();

  const bh = h - 10;
  const by = y + 5;
  const band = (half: number, top: string, bottom: string, radius: number, grow = 0): void => {
    const hw = Math.min(0.5, Math.max(0, half)) * travel;
    const g = ctx.createLinearGradient(0, by - grow, 0, by + bh + grow);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    ctx.fillStyle = g;
    capsule(ctx, mid - hw, by - grow, hw * 2, bh + grow * 2, radius);
    ctx.fill();
  };
  band(z.goodHalf, '#FFC862', '#D98F27', bh / 2);
  band(z.perfectHalf, '#5BF0A6', '#1BAA64', 4, 1);

  // the gold heart: a small glow and a bright core
  const jw = Math.max(5, z.jackpotHalf * travel * 2);
  const halo = glowSprite('#FFE680');
  ctx.drawImage(halo, mid - jw * 2.1, y - 9, jw * 4.2, h + 18);
  ctx.drawImage(halo, mid - jw * 1.2, y - 3, jw * 2.4, h + 6);
  const gold = ctx.createLinearGradient(0, y + 3, 0, y + h - 3);
  gold.addColorStop(0, '#FFFBE0');
  gold.addColorStop(0.5, '#FFDD55');
  gold.addColorStop(1, '#F0A81C');
  ctx.fillStyle = gold;
  capsule(ctx, mid - jw / 2, y + 3, jw, h - 6, 3);
  ctx.fill();

  // one quiet gloss line
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  capsule(ctx, mid - z.goodHalf * travel + 4, by + 1.5, z.goodHalf * travel * 2 - 8, 2.5);
  ctx.fill();
}

function pillSprite(w: number, h: number, dpr: number, z: Zones, fever: boolean): HTMLCanvasElement {
  const k = pillKey;
  if (
    !pill || k.w !== w || k.h !== h || k.dpr !== dpr || k.fever !== fever ||
    k.j !== z.jackpotHalf || k.p !== z.perfectHalf || k.g !== z.goodHalf
  ) {
    k.w = w;
    k.h = h;
    k.dpr = dpr;
    k.j = z.jackpotHalf;
    k.p = z.perfectHalf;
    k.g = z.goodHalf;
    k.fever = fever;
    pill = makeSprite(w + PAD * 2, h + PAD * 2, dpr, (ctx) => paintPill(ctx, w, h, z, fever), pill ?? undefined);
  }
  return pill;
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

/** The sweep meter inside rect. No words: the grade is announced once, by the stage. */
export function drawTimingBar(ctx: Ctx, rect: Rect, view: RenderView, dpr = 2): void {
  const { w, h } = rect;
  if (w <= 0 || h <= 0) return;
  trackLock(view);
  const calm = reducedMotion();
  const z = view.zones;
  const travel = w - EDGE * 2;
  const mid = rect.x + w / 2;
  const cy = rect.y + h / 2;
  const base = ctx.globalAlpha;
  // step back while the reward plays out
  const split = view.split;
  const quiet = split ? 1 - 0.45 * Math.min(1, Math.max(0, (split.t - 0.4) / 0.3)) : 1;
  ctx.globalAlpha = base * quiet;

  ctx.drawImage(pillSprite(w, h, dpr, z, view.feverActive), rect.x - PAD, rect.y - PAD, w + PAD * 2, h + PAD * 2);

  const held = view.lockedNeedle !== null;
  // soft pulse while the marker crosses the gold
  let near = 0;
  if (!held) {
    const d = (view.needle - 0.5) / Math.max(0.01, z.jackpotHalf * 2.4);
    near = Math.exp(-d * d);
    if (near > 0.02) {
      const gr = h * (1.05 + (calm ? 0 : near * 0.45));
      ctx.globalAlpha = base * quiet * near * 0.8;
      ctx.drawImage(glowSprite('#FFE680'), mid - gr * 1.25, cy - gr, gr * 2.5, gr * 2);
      ctx.globalAlpha = base * quiet;
    }
  }

  // one clean flash on strike
  const age = locked ? view.time - lock.at : 99;
  if (locked && age < FLASH_SECONDS) {
    const k = age / FLASH_SECONDS;
    const fade = (1 - k) * (1 - k);
    const half =
      lock.grade === 'JACKPOT' ? Math.max(z.jackpotHalf, 0.03)
        : lock.grade === 'PERFECT' ? z.perfectHalf
          : lock.grade === 'GOOD' ? z.goodHalf : 0.5;
    ctx.globalAlpha = base * quiet * fade * (lock.grade === 'MISS' ? 0.25 : 0.7);
    ctx.fillStyle = lock.grade === 'MISS' ? '#FF7A8C' : '#FFFFFF';
    const hw = half * travel + (lock.grade === 'MISS' ? EDGE - 3 : 0);
    capsule(ctx, mid - hw, rect.y + 3, hw * 2, h - 6, 6);
    ctx.fill();
    if (!calm) {
      const px = rect.x + EDGE + travel * lock.pos;
      const big = lock.grade === 'JACKPOT' ? 1.5 : lock.grade === 'PERFECT' ? 1.2 : 0.8;
      const grow = 1 - (1 - k) ** 3;
      ctx.globalAlpha = base * quiet * (1 - k);
      ctx.strokeStyle = GRADE_COLOR[lock.grade];
      ctx.lineWidth = 3.5 * (1 - k) + 0.5;
      ctx.beginPath();
      ctx.ellipse(px, cy, 8 + 34 * grow * big, 10 + 15 * grow * big, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = base * quiet;
  }

  // ghost of the last strike, once the needle is moving again (Mega-Geode)
  if (locked && lock.releasedAt !== null) {
    const k = Math.min(1, (view.time - lock.releasedAt) / GHOST_SECONDS);
    ctx.globalAlpha = base * quiet * 0.5 * (1 - k);
    ctx.fillStyle = GRADE_COLOR[lock.grade];
    capsule(ctx, rect.x + EDGE + travel * lock.pos - 2.5, rect.y - 3, 5, h + 6);
    ctx.fill();
    ctx.globalAlpha = base * quiet;
  }

  // the marker
  const x = rect.x + EDGE + travel * view.needle;
  const pop = calm ? 0 : held ? 4 * Math.max(0, 1 - age / 0.2) : near * 2;
  const mh = h + 10 + pop * 2;
  const mw = 5 + pop * 0.4;
  ctx.globalAlpha = base * quiet * (0.35 + 0.45 * near);
  ctx.drawImage(glowSprite('#FFF8E6'), x - 11, cy - mh * 0.7, 22, mh * 1.4);
  ctx.globalAlpha = base * quiet;
  ctx.fillStyle = 'rgba(24,18,38,0.75)';
  capsule(ctx, x - mw / 2 - 1.5, cy - mh / 2 - 1.5, mw + 3, mh + 3);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  capsule(ctx, x - mw / 2, cy - mh / 2, mw, mh);
  ctx.fill();

  if (view.feverActive) {
    const left = Math.max(0, Math.min(1, view.feverTimeLeft / Math.max(0.01, view.feverDuration)));
    if (left > 0.01) {
      ctx.fillStyle = '#FFB52E';
      const lw = (w - 40) * left;
      capsule(ctx, mid - lw / 2, rect.y + h + 7, lw, 4);
      ctx.fill();
    }
  }

  // blows landed on a Mega-Geode
  const g = view.geode;
  if (g.isMega && !split) {
    const y = rect.y + h + (view.feverActive ? 20 : 14);
    for (let i = 0; i < g.hitsNeeded; i++) {
      const px = mid + (i - (g.hitsNeeded - 1) / 2) * 17;
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(px, y, 6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = i < g.hitsDone ? '#FFD84A' : '#5B5078';
      ctx.beginPath();
      ctx.arc(px, y, 4, 0, TAU);
      ctx.fill();
    }
  }
  ctx.globalAlpha = base;
}

// ------------------------------------------------------------------ dial

const DIAL_PAD = 30;
const TRACK = 11; // half thickness of the ring
let ring: HTMLCanvasElement | null = null;
let ringKey = '';
const captions: Array<{ key: string; canvas: HTMLCanvasElement } | undefined> = [];
const CAPTION_W = 190;
const CAPTION_H = 46;
/** One line only, for short screens where two would run under the dock. */
const CAPTION_SHORT = 28;

function ringSprite(R: number, dpr: number): HTMLCanvasElement {
  const key = `${R}|${dpr}`;
  if (!ring || key !== ringKey) {
    ringKey = key;
    const size = (R + DIAL_PAD) * 2;
    ring = makeSprite(size, size, dpr, (ctx) => {
      const c = R + DIAL_PAD;
      const circle = (dy: number, width: number, style: string): void => {
        ctx.strokeStyle = style;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.arc(c, c + dy, R, 0, TAU);
        ctx.stroke();
      };
      circle(4, TRACK * 2 + 6, 'rgba(12,8,20,0.28)');
      circle(0, TRACK * 2 + 4, INK);
      circle(0, TRACK * 2, '#2A2340');
      for (const rim of [R - TRACK + 1.5, R + TRACK - 1.5]) {
        ctx.strokeStyle = 'rgba(255,244,220,0.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(c, c, rim, 0, TAU);
        ctx.stroke();
      }
    }, ring ?? undefined);
  }
  return ring;
}

function captionSprite(dpr: number, short: boolean): HTMLCanvasElement {
  const key = `${dpr}|${typeof document !== 'undefined' && document.fonts?.status}`;
  const i = short ? 1 : 0;
  const had = captions[i];
  if (had && had.key === key) return had.canvas;
  const h = short ? CAPTION_SHORT : CAPTION_H;
  const canvas = makeSprite(CAPTION_W, h, dpr, (ctx) => {
    ctx.fillStyle = 'rgba(27,22,41,0.92)';
    capsule(ctx, 1, 1, CAPTION_W - 2, h - 2, short ? 13 : 18);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = displayFont(short ? 15 : 17);
    ctx.fillStyle = '#7CF5B4';
    ctx.fillText('Tap on the green', CAPTION_W / 2, short ? h / 2 : 16);
    if (short) return;
    ctx.font = bodyFont(12, 900);
    ctx.fillStyle = CREAM;
    ctx.fillText(`Hit x${RECUT_WIN_MULT}  \u00B7  Miss x${RECUT_FAIL_MULT}`, CAPTION_W / 2, 33);
  }, had?.canvas);
  captions[i] = { key, canvas };
  return canvas;
}

/** Circular re-cut dial around the geode. Call only when view.recut is set. */
export function drawRecutDial(
  ctx: Ctx, dial: { x: number; y: number; r: number }, view: RenderView, dpr = 2, floor = Infinity,
): void {
  const d = view.recut as (Partial<RecutDialState> & NonNullable<RenderView['recut']>) | null;
  if (!d) return;
  const { x, y } = dial;
  const R = dial.r;
  const age = d.t ?? view.phaseTime;
  const result = d.result ?? null;
  const resultT = d.resultT ?? 0;
  const calm = reducedMotion();
  const inside = inArc(d.angle, d.windowStart, d.windowSize);
  const end = d.windowStart + d.windowSize;
  const base = ctx.globalAlpha;
  // once resolved the dial steps back so the result can be read
  const alpha = base * (result === null ? Math.min(1, age / 0.15 + 0.2) : 1 - 0.65 * Math.min(1, resultT / 0.35));
  ctx.globalAlpha = alpha;
  ctx.save();
  if (!calm && result === null && age < 0.25) {
    const k = 1 - (1 - age / 0.25) ** 3;
    ctx.translate(x, y);
    ctx.scale(0.86 + 0.14 * k, 0.86 + 0.14 * k);
    ctx.translate(-x, -y);
  }

  const size = (R + DIAL_PAD) * 2;
  ctx.drawImage(ringSprite(R, dpr), x - size / 2, y - size / 2, size, size);

  const arc = (from: number, to: number, width: number, style: string): void => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(x, y, R, from, to);
    ctx.stroke();
  };

  // the target
  const lit = inside && result === null;
  const pulse = calm ? 0.5 : 0.5 + 0.5 * Math.sin(view.time * 5);
  ctx.lineCap = 'round';
  arc(d.windowStart, end, TRACK * 2 + (lit ? 14 : 8), lit ? 'rgba(95,240,166,0.4)' : `rgba(95,240,166,${0.12 + 0.12 * pulse})`);
  arc(d.windowStart, end, TRACK * 2 - 3, INK);
  arc(d.windowStart, end, TRACK * 2 - 7, lit ? '#8CFFC4' : '#2FD584');

  // short trail, then the white marker
  if (result === null && !calm) {
    const sweep = Math.min(0.7, age * 2.6);
    ctx.lineCap = 'butt';
    for (let i = 0; i < 4; i++) {
      arc(d.angle - sweep * ((i + 1) / 4), d.angle - sweep * (i / 4), 7 - i, `rgba(255,248,230,${0.34 - i * 0.08})`);
    }
  }
  const cos = Math.cos(d.angle);
  const sin = Math.sin(d.angle);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + cos * (R - TRACK - 5), y + sin * (R - TRACK - 5));
  ctx.lineTo(x + cos * (R + TRACK + 5), y + sin * (R + TRACK + 5));
  ctx.strokeStyle = 'rgba(24,18,38,0.8)';
  ctx.lineWidth = 9;
  ctx.stroke();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 5.5;
  ctx.stroke();

  if (result === null) {
    const remaining = RECUT_TIMEOUT - age;
    if (remaining < 3) countdown(ctx, x, y, R - TRACK - 9, Math.max(0.001, remaining / 3));
    const want = y + R + TRACK + 30;
    const short = want + CAPTION_H / 2 > floor;
    const h = short ? CAPTION_SHORT : CAPTION_H;
    const cy = Math.min(want, floor - h / 2 - 2);
    ctx.drawImage(captionSprite(dpr, short), x - CAPTION_W / 2, cy - h / 2, CAPTION_W, h);
  } else if (!calm && resultT < 0.5) {
    const p = resultT / 0.5;
    ctx.globalAlpha = base * (1 - p);
    ctx.strokeStyle = result === 'win' ? '#FFE680' : '#FF8095';
    ctx.lineWidth = 8 * (1 - p) + 1;
    ctx.beginPath();
    ctx.arc(x, y, R + 34 * (1 - (1 - p) ** 3), 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = base;
}

/** The thin countdown shown when an ignored dial is about to give up. */
function countdown(ctx: Ctx, x: number, y: number, r: number, left: number): void {
  ctx.strokeStyle = '#FF9A4A';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * left);
  ctx.stroke();
}
