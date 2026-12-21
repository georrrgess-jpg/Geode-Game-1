/**
 * The timing gauge and the re-cut dial. Owned by Agent 4.
 * Everything is derived from the view, apart from a little per-view memory for
 * the needle trail and the lock-in flash.
 */
import { CREAM, displayFont, INK } from '../shared/theme';
import type { HitGrade, RenderView } from '../shared/types';
import { RECUT_FAIL_MULT, RECUT_TIMEOUT, RECUT_WIN_MULT } from './balance';
import { inArc, TAU, type RecutDialState } from './dialState';

type Ctx = CanvasRenderingContext2D;
type Rect = { x: number; y: number; w: number; h: number };

const GRADE_STYLE: Record<HitGrade, { label: string; fill: string; rays: string }> = {
  MISS: { label: 'MISS', fill: '#FF8095', rays: '#C2465C' },
  GOOD: { label: 'GOOD', fill: '#FFD24A', rays: '#FFB31F' },
  PERFECT: { label: 'PERFECT!', fill: '#5CF0A0', rays: '#38E08A' },
  JACKPOT: { label: 'JACKPOT!', fill: '#FF86CC', rays: '#FF4FB0' },
};

const TRAIL_SECONDS = 0.11;
const FLASH_SECONDS = 0.34;
const GHOST_SECONDS = 0.55;

interface BarMemory {
  trail: Array<{ time: number; needle: number }>;
  geodeId: number;
  lock: { pos: number; grade: HitGrade; at: number; releasedAt: number | null } | null;
}

const memory = new WeakMap<RenderView, BarMemory>();

let motionQuery: MediaQueryList | null | undefined;
function reducedMotion(): boolean {
  if (motionQuery === undefined) {
    motionQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  }
  return motionQuery?.matches ?? false;
}

const easeOutBack = (t: number): number => {
  const u = Math.min(1, Math.max(0, t)) - 1;
  return 1 + 2.7 * u * u * u + 1.7 * u * u;
};

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}

function vGradient(ctx: Ctx, y: number, h: number, ...colors: string[]): CanvasGradient {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  colors.forEach((c, i) => g.addColorStop(i / Math.max(1, colors.length - 1), c));
  return g;
}

function sparkle(ctx: Ctx, x: number, y: number, r: number, color: string, alpha = 1): void {
  if (r <= 0 || alpha <= 0) return;
  const a = ctx.globalAlpha;
  ctx.globalAlpha = a * Math.min(1, alpha);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * 0.16, y - r * 0.16, x + r, y);
  ctx.quadraticCurveTo(x + r * 0.16, y + r * 0.16, x, y + r);
  ctx.quadraticCurveTo(x - r * 0.16, y + r * 0.16, x - r, y);
  ctx.quadraticCurveTo(x - r * 0.16, y - r * 0.16, x, y - r);
  ctx.fill();
  ctx.globalAlpha = a;
}

function inkText(ctx: Ctx, text: string, x: number, y: number, size: number, fill: string, stroke = 3): void {
  ctx.font = displayFont(size);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = stroke;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

// ------------------------------------------------------------------ memory

function track(view: RenderView): BarMemory {
  let m = memory.get(view);
  if (!m) {
    m = { trail: [], geodeId: view.geode.id, lock: null };
    memory.set(view, m);
  }
  if (m.geodeId !== view.geode.id) {
    m.geodeId = view.geode.id;
    m.lock = null;
  }
  const last = m.trail[m.trail.length - 1];
  if (last && (view.time < last.time || view.time - last.time > 0.25)) m.trail.length = 0;
  if (!last || view.time !== last.time) m.trail.push({ time: view.time, needle: view.needle });
  while (m.trail.length > 2 && view.time - m.trail[0]!.time > TRAIL_SECONDS) m.trail.shift();

  const grade = view.swing?.grade ?? view.lastGrade;
  if (view.lockedNeedle !== null && grade) {
    const l = m.lock;
    if (!l || l.releasedAt !== null || l.pos !== view.lockedNeedle) {
      m.lock = { pos: view.lockedNeedle, grade, at: view.time, releasedAt: null };
      m.trail.length = 0;
    }
  } else if (m.lock) {
    if (m.lock.releasedAt === null) m.lock.releasedAt = view.time;
    if (view.time - m.lock.releasedAt > GHOST_SECONDS) m.lock = null;
  }
  return m;
}

// ------------------------------------------------------------------ gauge

function drawFrame(ctx: Ctx, r: Rect, view: RenderView): void {
  const fx = r.x - 9;
  const fy = r.y - 5;
  const fw = r.w + 18;
  const fh = r.h + 10;

  // Hard drop shadow so the gauge lifts off the wood behind it.
  ctx.fillStyle = 'rgba(30,27,46,0.42)';
  roundRect(ctx, fx - 5, fy + 6, fw + 10, fh, 12);
  ctx.fill();

  if (view.feverActive) {
    const pulse = reducedMotion() ? 0.5 : 0.5 + 0.5 * Math.sin(view.time * 9);
    ctx.save();
    ctx.shadowColor = '#FFD83D';
    ctx.shadowBlur = 16 + 14 * pulse;
    ctx.fillStyle = '#FFB31F';
    roundRect(ctx, fx - 2, fy - 2, fw + 4, fh + 4, 13);
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = view.feverActive
    ? vGradient(ctx, fy, fh, '#FFF3B0', '#FFC22E', '#B86A06')
    : vGradient(ctx, fy, fh, '#A8703F', '#6E4324', '#452715');
  roundRect(ctx, fx, fy, fw, fh, 11);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();
  // Bevel light from the upper left.
  ctx.strokeStyle = 'rgba(255,240,205,0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(fx + 12, fy + 2.5);
  ctx.lineTo(fx + fw - 12, fy + 2.5);
  ctx.stroke();
}

function band(ctx: Ctx, r: Rect, half: number, colors: string[]): void {
  const h = Math.min(0.5, Math.max(0, half));
  const x = r.x + r.w * (0.5 - h);
  const w = r.w * h * 2;
  ctx.fillStyle = vGradient(ctx, r.y, r.h, ...colors);
  ctx.fillRect(x, r.y, w, r.h);
  ctx.fillStyle = INK;
  ctx.fillRect(x - 1, r.y, 2, r.h);
  ctx.fillRect(x + w - 1, r.y, 2, r.h);
}

function drawTrack(ctx: Ctx, r: Rect, view: RenderView): void {
  const { zones, time } = view;
  ctx.save();
  roundRect(ctx, r.x, r.y, r.w, r.h, 7);
  ctx.clip();

  // MISS: dull brick with hatching, visibly the place not to be.
  ctx.fillStyle = vGradient(ctx, r.y, r.h, '#8E4550', '#63293A');
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.strokeStyle = 'rgba(30,27,46,0.28)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = r.x - r.h; x < r.x + r.w; x += 10) {
    ctx.moveTo(x, r.y + r.h);
    ctx.lineTo(x + r.h, r.y);
  }
  ctx.stroke();

  band(ctx, r, zones.goodHalf, ['#FFDD6B', '#F7B32B', '#D98207']);
  band(ctx, r, zones.perfectHalf, ['#8CF7BC', '#27CE74', '#0F8E50']);
  band(ctx, r, zones.jackpotHalf, ['#FFD6F0', '#FF4FB0', '#C41D80']);

  // Travelling gleam during Gold Fever.
  if (view.feverActive && !reducedMotion()) {
    const gx = r.x + (((time * 0.9) % 1.4) - 0.2) * r.w;
    ctx.fillStyle = 'rgba(255,250,220,0.45)';
    ctx.beginPath();
    ctx.moveTo(gx, r.y + r.h);
    ctx.lineTo(gx + 14, r.y);
    ctx.lineTo(gx + 30, r.y);
    ctx.lineTo(gx + 16, r.y + r.h);
    ctx.fill();
  }

  // Gloss along the top and an inner shadow under the frame lip.
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.fillRect(r.x, r.y + 3, r.w, r.h * 0.24);
  ctx.fillStyle = 'rgba(30,27,46,0.35)';
  ctx.fillRect(r.x, r.y, r.w, 2.5);
  ctx.restore();

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  roundRect(ctx, r.x, r.y, r.w, r.h, 7);
  ctx.stroke();

  // Band names, only where there is comfortably room for them.
  const size = Math.max(9, Math.round(r.h * 0.5));
  const mid = r.y + r.h / 2 + 1;
  const missW = (0.5 - zones.goodHalf) * r.w;
  const goodW = (zones.goodHalf - zones.perfectHalf) * r.w;
  ctx.font = displayFont(size);
  if (missW > ctx.measureText('MISS').width + 16) {
    inkText(ctx, 'MISS', r.x + missW / 2 + 2, mid, size, '#FFD9DE');
    inkText(ctx, 'MISS', r.x + r.w - missW / 2 - 2, mid, size, '#FFD9DE');
  }
  if (goodW > ctx.measureText('GOOD').width + 12) {
    inkText(ctx, 'GOOD', r.x + r.w * (0.5 - zones.goodHalf) + goodW / 2, mid, size, '#FFF7D6');
    inkText(ctx, 'GOOD', r.x + r.w * (0.5 + zones.goodHalf) - goodW / 2, mid, size, '#FFF7D6');
  }

  // A glint marks the jackpot core however narrow it is.
  const tw = reducedMotion() ? 1 : 0.8 + 0.2 * Math.sin(time * 6);
  sparkle(ctx, r.x + r.w / 2, r.y + r.h / 2, r.h * 0.34 * tw, '#FFFFFF', 0.95);
}

function drawCaps(ctx: Ctx, r: Rect): void {
  const h = r.h + 18;
  const y = r.y - 9;
  for (const x of [r.x - 16, r.x + r.w + 2]) {
    const g = ctx.createLinearGradient(x, y, x + 14, y + h);
    g.addColorStop(0, '#FFF0B8');
    g.addColorStop(0.35, '#EDB640');
    g.addColorStop(0.75, '#B57817');
    g.addColorStop(1, '#7A4C0C');
    ctx.fillStyle = g;
    roundRect(ctx, x, y, 14, h, 6);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,250,225,0.8)';
    roundRect(ctx, x + 2.5, y + 4, 3, h - 14, 1.5);
    ctx.fill();
    for (const ry of [y + 7, y + h - 7]) {
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(x + 8, ry, 2.6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#FFE9A0';
      ctx.beginPath();
      ctx.arc(x + 7.4, ry - 0.6, 1, 0, TAU);
      ctx.fill();
    }
  }
}

function needlePath(ctx: Ctx, x: number, r: Rect): void {
  const top = r.y - 5;
  const bottom = r.y + r.h + 8;
  ctx.beginPath();
  // Ruby arrowhead above the frame, tapering blade through the track.
  ctx.moveTo(x - 9, top - 13);
  ctx.quadraticCurveTo(x, top - 17, x + 9, top - 13);
  ctx.lineTo(x + 3.5, top);
  ctx.lineTo(x + 3, bottom - 5);
  ctx.lineTo(x, bottom);
  ctx.lineTo(x - 3, bottom - 5);
  ctx.lineTo(x - 3.5, top);
  ctx.closePath();
}

function drawNeedle(ctx: Ctx, r: Rect, view: RenderView, m: BarMemory): void {
  const x = r.x + r.w * view.needle;

  // Motion smear: a tapering wash from where the needle just was.
  const from = m.trail[0];
  if (from && view.lockedNeedle === null && !reducedMotion()) {
    const tail = r.x + r.w * from.needle;
    if (Math.abs(x - tail) > 1) {
      const g = ctx.createLinearGradient(tail, 0, x, 0);
      g.addColorStop(0, 'rgba(255,248,225,0)');
      g.addColorStop(1, 'rgba(255,248,225,0.72)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(tail, r.y + r.h * 0.42);
      ctx.lineTo(x, r.y - 2);
      ctx.lineTo(x, r.y + r.h + 2);
      ctx.lineTo(tail, r.y + r.h * 0.58);
      ctx.closePath();
      ctx.fill();
    }
  }

  needlePath(ctx, x, r);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = CREAM;
  ctx.fill();
  // Ruby head.
  const top = r.y - 5;
  ctx.fillStyle = vGradient(ctx, top - 17, 17, '#FF8C9C', '#D11F48');
  ctx.beginPath();
  ctx.moveTo(x - 7.5, top - 12);
  ctx.quadraticCurveTo(x, top - 15.5, x + 7.5, top - 12);
  ctx.lineTo(x + 2, top - 2);
  ctx.lineTo(x - 2, top - 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(x - 3, top - 10.5, 1.8, 0, TAU);
  ctx.fill();
}

function drawLockFlash(ctx: Ctx, r: Rect, view: RenderView, m: BarMemory): void {
  const lock = m.lock;
  if (!lock) return;
  const style = GRADE_STYLE[lock.grade];
  const age = view.time - lock.at;
  const fade = lock.releasedAt === null ? 1 : 1 - Math.min(1, (view.time - lock.releasedAt) / GHOST_SECONDS);
  const x = r.x + r.w * lock.pos;
  const cy = r.y + r.h / 2;

  ctx.save();
  ctx.globalAlpha = fade;
  if (age < FLASH_SECONDS) {
    const k = age / FLASH_SECONDS;
    const calm = reducedMotion();
    const strength = lock.grade === 'JACKPOT' ? 1.5 : lock.grade === 'PERFECT' ? 1.2 : 0.85;
    ctx.globalAlpha = fade * (1 - k);
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, x - 9, r.y - 3, 18, r.h + 6, 6);
    ctx.fill();
    if (!calm) {
      ctx.strokeStyle = style.rays;
      ctx.lineCap = 'round';
      ctx.lineWidth = 4 * (1 - k) + 1;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU + 0.3;
        const inner = 14 + 26 * k * strength;
        const outer = inner + 12 * strength * (1 - k);
        ctx.moveTo(x + Math.cos(a) * inner, cy + Math.sin(a) * inner * 0.75);
        ctx.lineTo(x + Math.cos(a) * outer, cy + Math.sin(a) * outer * 0.75);
      }
      ctx.stroke();
      ctx.lineWidth = 3 * (1 - k);
      ctx.beginPath();
      ctx.ellipse(x, cy, 10 + 36 * k * strength, 8 + 22 * k * strength, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = fade;
  }

  // Grade tag, popped just above the locked needle.
  const pop = reducedMotion() ? 1 : easeOutBack(age / 0.22);
  const size = lock.grade === 'JACKPOT' ? 17 : 16;
  ctx.font = displayFont(size);
  const tw = ctx.measureText(style.label).width + 20;
  const th = 23;
  const tx = Math.min(r.x + r.w - tw / 2 + 12, Math.max(r.x + tw / 2 - 12, x));
  const ty = r.y - 34;
  ctx.translate(tx, ty);
  ctx.scale(pop, pop);
  ctx.fillStyle = 'rgba(30,27,46,0.4)';
  roundRect(ctx, -tw / 2, -th / 2 + 3, tw, th, 9);
  ctx.fill();
  ctx.fillStyle = INK;
  roundRect(ctx, -tw / 2, -th / 2, tw, th, 9);
  ctx.fill();
  ctx.strokeStyle = style.fill;
  ctx.lineWidth = 2;
  roundRect(ctx, -tw / 2 + 2, -th / 2 + 2, tw - 4, th - 4, 7);
  ctx.stroke();
  inkText(ctx, style.label, 0, 1, size, style.fill, 2);
  if (lock.grade === 'PERFECT' || lock.grade === 'JACKPOT') {
    sparkle(ctx, -tw / 2 + 1, -th / 2 + 1, 6, '#FFFFFF');
    sparkle(ctx, tw / 2 - 2, th / 2 - 1, 4.5, '#FFFFFF');
  }
  ctx.restore();
}

function drawFeverExtras(ctx: Ctx, r: Rect, view: RenderView): void {
  if (!view.feverActive) return;
  // Burn-down line under the gauge.
  const left = Math.max(0, Math.min(1, view.feverTimeLeft / Math.max(0.01, view.feverDuration)));
  const y = r.y + r.h + 11;
  ctx.fillStyle = INK;
  roundRect(ctx, r.x + 6, y, r.w - 12, 7, 3.5);
  ctx.fill();
  if (left > 0) {
    ctx.fillStyle = vGradient(ctx, y + 1.5, 4, '#FFF3B0', '#FF8A1E');
    roundRect(ctx, r.x + 7.5, y + 1.5, Math.max(4, (r.w - 15) * left), 4, 2);
    ctx.fill();
  }
  if (reducedMotion()) return;
  for (let i = 0; i < 6; i++) {
    const p = (view.time * 0.7 + i * 0.37) % 1;
    const x = r.x + r.w * ((i * 0.618 + 0.08) % 1);
    sparkle(ctx, x, r.y - 6 - p * 16, 5 * Math.sin(p * Math.PI), '#FFF2A8');
  }
}

/** Three gems under the gauge count the blows landed on a Mega-Geode. */
function drawMegaPips(ctx: Ctx, r: Rect, view: RenderView): void {
  const g = view.geode;
  if (!g.isMega || view.split) return;
  const y = r.y + r.h + (view.feverActive ? 30 : 18);
  for (let i = 0; i < g.hitsNeeded; i++) {
    const x = r.x + r.w / 2 + (i - (g.hitsNeeded - 1) / 2) * 20;
    const done = i < g.hitsDone;
    ctx.beginPath();
    ctx.moveTo(x, y - 8);
    ctx.lineTo(x + 7, y);
    ctx.lineTo(x, y + 8);
    ctx.lineTo(x - 7, y);
    ctx.closePath();
    ctx.fillStyle = done ? vGradient(ctx, y - 8, 16, '#FFE9A8', '#FF7A2F') : '#4A3550';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.fill();
    if (done) sparkle(ctx, x - 2, y - 2, 3.5, '#FFFFFF');
  }
}

/** Horizontal timing bar inside rect, with zones and needle from the view. */
export function drawTimingBar(
  ctx: CanvasRenderingContext2D, rect: { x: number; y: number; w: number; h: number }, view: RenderView,
): void {
  if (rect.w <= 0 || rect.h <= 0) return;
  const m = track(view);
  ctx.save();
  drawFrame(ctx, rect, view);
  drawTrack(ctx, rect, view);
  drawCaps(ctx, rect);
  drawMegaPips(ctx, rect, view);
  drawFeverExtras(ctx, rect, view);
  // After an impact released the lock, the needle is live again and the tag lingers.
  drawNeedle(ctx, rect, view, m);
  drawLockFlash(ctx, rect, view, m);
  ctx.restore();
}

// ------------------------------------------------------------------ dial

function arcBand(ctx: Ctx, x: number, y: number, inner: number, outer: number, from: number, to: number): void {
  ctx.beginPath();
  ctx.arc(x, y, outer, from, to);
  ctx.arc(x, y, inner, to, from, true);
  ctx.closePath();
}

function pill(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string | CanvasGradient): void {
  ctx.fillStyle = 'rgba(30,27,46,0.45)';
  roundRect(ctx, x - w / 2, y - h / 2 + 4, w, h, 14);
  ctx.fill();
  ctx.fillStyle = fill;
  roundRect(ctx, x - w / 2, y - h / 2, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();
}

function labelPill(
  ctx: Ctx, x: number, y: number, title: string, sub: string, titleColor: string, fill: [string, string], scale: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.font = displayFont(19);
  const tw = ctx.measureText(title).width;
  ctx.font = displayFont(13);
  const w = Math.max(tw, ctx.measureText(sub).width) + 30;
  pill(ctx, 0, 0, w, 44, vGradient(ctx, -22, 44, ...fill));
  inkText(ctx, title, 0, -7, 19, titleColor, 4);
  inkText(ctx, sub, 0, 12, 13, CREAM, 3);
  ctx.restore();
}

/** Circular re-cut dial around the geode. Call only when view.recut is set. */
export function drawRecutDial(
  ctx: CanvasRenderingContext2D, dial: { x: number; y: number; r: number }, view: RenderView,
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

  ctx.save();
  const intro = calm ? 1 : easeOutBack(age / 0.25);
  if (result === null && intro !== 1) {
    ctx.translate(x, y);
    ctx.scale(0.85 + 0.15 * intro, 0.85 + 0.15 * intro);
    ctx.translate(-x, -y);
  }

  // Ring: shadow, dark enamel bed, brass rims.
  ctx.fillStyle = 'rgba(30,27,46,0.35)';
  arcBand(ctx, x, y + 5, R - 13, R + 13, 0, TAU);
  ctx.fill('evenodd');
  const bed = ctx.createRadialGradient(x, y, R - 13, x, y, R + 13);
  bed.addColorStop(0, '#2B2440');
  bed.addColorStop(0.5, '#4A3F66');
  bed.addColorStop(1, '#2B2440');
  ctx.fillStyle = bed;
  arcBand(ctx, x, y, R - 12, R + 12, 0, TAU);
  ctx.fill('evenodd');
  for (const rim of [R - 13, R + 13]) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(x, y, rim, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = '#E3AA3A';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,244,220,0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    ctx.moveTo(x + Math.cos(a) * (R - 5), y + Math.sin(a) * (R - 5));
    ctx.lineTo(x + Math.cos(a) * (R + 5), y + Math.sin(a) * (R + 5));
  }
  ctx.stroke();

  // Target arc, proud of the ring so it reads as the goal.
  const pulse = calm ? 0.5 : 0.5 + 0.5 * Math.sin(view.time * 7);
  ctx.save();
  ctx.shadowColor = '#5CF0A0';
  ctx.shadowBlur = inside && result === null ? 28 : 8 + 8 * pulse;
  const green = ctx.createRadialGradient(x, y, R - 16, x, y, R + 16);
  green.addColorStop(0, '#0F8E50');
  green.addColorStop(0.55, inside ? '#8CFFC4' : '#35DD85');
  green.addColorStop(1, '#A9FFD0');
  ctx.fillStyle = green;
  arcBand(ctx, x, y, R - 16, R + 16, d.windowStart, end);
  ctx.fill();
  ctx.restore();
  arcBand(ctx, x, y, R - 16, R + 16, d.windowStart, end);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.stroke();
  const mid = d.windowStart + d.windowSize / 2;
  sparkle(ctx, x + Math.cos(mid) * R, y + Math.sin(mid) * R, 9 + 2 * pulse, '#FFFFFF');

  // Sweeping trail.
  if (result === null && !calm) {
    const sweep = Math.min(1.1, age * 4.2);
    const steps = 22;
    for (let i = 0; i < steps; i++) {
      const k = i / steps;
      ctx.fillStyle = `rgba(255,236,170,${(0.5 * (1 - k) * (1 - k)).toFixed(3)})`;
      arcBand(ctx, x, y, R - 10 + 8 * k, R + 10 - 8 * k, d.angle - sweep * (k + 1 / steps), d.angle - sweep * k);
      ctx.fill();
    }
  }

  // Needle: a cream blade across the ring with a ruby bead outside.
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(d.angle);
  ctx.beginPath();
  ctx.moveTo(R - 26, 0);
  ctx.lineTo(R - 10, -5);
  ctx.lineTo(R + 20, -4);
  ctx.lineTo(R + 20, 4);
  ctx.lineTo(R - 10, 5);
  ctx.closePath();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = CREAM;
  ctx.fill();
  ctx.fillStyle = '#E62E58';
  ctx.beginPath();
  ctx.arc(R + 21, 0, 7.5, 0, TAU);
  ctx.lineWidth = 3;
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(R + 19, -2.5, 2.2, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Patience ring: drains over the last seconds before the dial gives up.
  const remaining = RECUT_TIMEOUT - age;
  if (result === null && remaining < 3) {
    ctx.strokeStyle = '#FF7A2F';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y, R - 22, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0.001, remaining / 3));
    ctx.stroke();
  }

  const labelY = y + R + 40;
  if (result === null) {
    labelPill(
      ctx, x, labelY, 'TAP ON THE GREEN!', `Hit x${RECUT_WIN_MULT}  \u00B7  Miss x${RECUT_FAIL_MULT}`,
      '#7CFFB6', ['#4A3F66', '#2B2440'], 1,
    );
  } else {
    const win = result === 'win';
    const k = calm ? 1 : easeOutBack(resultT / 0.3);
    if (win && !calm && resultT < 0.6) {
      const p = resultT / 0.6;
      ctx.strokeStyle = `rgba(255,232,140,${(1 - p).toFixed(3)})`;
      ctx.lineCap = 'round';
      ctx.lineWidth = 6 * (1 - p) + 1;
      ctx.beginPath();
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU;
        ctx.moveTo(x + Math.cos(a) * (R + 14 + 30 * p), y + Math.sin(a) * (R + 14 + 30 * p));
        ctx.lineTo(x + Math.cos(a) * (R + 30 + 40 * p), y + Math.sin(a) * (R + 30 + 40 * p));
      }
      ctx.stroke();
    }
    labelPill(
      ctx, x, labelY,
      win ? 'CLEAN CUT!' : 'CHIPPED!',
      win ? `Value x${RECUT_WIN_MULT}` : `Value x${RECUT_FAIL_MULT}`,
      win ? '#FFE27A' : '#FF9AAB',
      win ? ['#1F9E63', '#11663F'] : ['#8E3B4B', '#5C2233'],
      Math.max(0.2, k),
    );
  }
  ctx.restore();
}
