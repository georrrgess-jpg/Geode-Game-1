/** Hidden delights: the peeking workshop cat and the window butterfly (rendered, posed here). */
import { INK } from '../shared/theme';
import {
  type Ctx, type Rect, circle, clamp, glow, ink, paint, rng, rr, sparkle, stud,
} from './bgPaint';
import { FRAMES, art, place, tinted } from './bgArt';

const FIRST_PEEK = 12;
const STAY = 7;
const GAP_MIN = 35;
const GAP_SPREAD = 25;
const PURR = 2.6;

const outBack = (t: number): number => {
  const k = t - 1;
  return 1 + 2.4 * k * k * k + 1.4 * k * k;
};

/** Cat visit schedule, driven purely by engine time. */
export class CatVisits {
  private rand = rng(4711);
  private start = -1;
  private end = -1;
  private next = FIRST_PEEK;
  private last = 0;
  pokedAt = -99;

  tick(time: number): void {
    if (time < this.last - 1) {
      this.start = this.end = -1;
      this.next = time + FIRST_PEEK;
      this.pokedAt = -99;
    }
    this.last = time;
    if (time >= this.next) {
      this.start = time;
      this.end = time + STAY;
      this.next = this.end + GAP_MIN + this.rand() * GAP_SPREAD;
    }
  }

  /** 0 hidden .. 1 fully up (overshoots slightly on the way in). */
  rise(time: number): number {
    if (this.start < 0 || time < this.start || time > this.end) return 0;
    const inK = clamp((time - this.start) / 0.6, 0, 1);
    const outK = clamp((this.end - time) / 0.45, 0, 1);
    return Math.min(outBack(inK), outK * outK * (3 - 2 * outK));
  }

  poke(time: number): void {
    this.tick(time);
    if (this.rise(time) <= 0) return;
    this.pokedAt = time;
    this.end = Math.max(this.end, time + PURR + 0.8);
    this.next = Math.max(this.next, this.end + GAP_MIN);
  }

  /** Seconds since this visit began. */
  age(time: number): number {
    return this.start < 0 ? 0 : time - this.start;
  }

  since(time: number): number | null {
    const a = time - this.pokedAt;
    return a >= 0 && a < PURR ? a : null;
  }
}

/** Draw the cat peeking over the bottom edge of the stage at (x, baseY). */
export function drawCat(
  ctx: Ctx, x: number, baseY: number, s: number, rise: number, time: number, purr: number | null, era: number,
  age = 99,
): void {
  if (rise <= 0) return;
  const lift = (1 - rise) * 76 * s;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - 70 * s, baseY - 110 * s, 140 * s, 110 * s + 3);
  ctx.clip();
  const buzz = purr !== null ? Math.sin(time * 52) * 0.8 : 0;
  ctx.translate(x + buzz, baseY + lift);
  ctx.scale(s, s);

  // Tail flicking behind.
  const flick = Math.sin(time * (purr !== null ? 7 : 2.6));
  ctx.save();
  ctx.translate(-18, 10);
  ctx.rotate(flick * 0.14);
  place(ctx, art('cat-tail'), FRAMES.catTail, 0, 0, 1);
  ctx.restore();

  // Shoulders.
  place(ctx, art('cat-body'), FRAMES.catBody, 0, 8, 1);

  // Head: tilting, with a twitch now and then, eyes shut while blinking or purring.
  ctx.save();
  ctx.translate(0, -22);
  const twitch = time % 3.7 < 0.18 ? 0.07 : 0;
  ctx.rotate((purr !== null ? Math.sin(purr * 4) * 0.13 : Math.sin(time * 0.9) * 0.05) + twitch);
  const happy = purr !== null || time % 3.1 < 0.13;
  place(ctx, art(happy ? 'cat-happy' : 'cat-head'), FRAMES.catHead, 0, 0, 1);
  ctx.restore();

  // Collar, fancier in the fancier workshops.
  const collar = ['#c2453a', '#3f7d68', '#2f6e9e', '#a31d3c', '#3f9a54', '#6d3fc0'][era] ?? '#c2453a';
  ctx.beginPath();
  ctx.moveTo(-17, -1);
  ctx.quadraticCurveTo(0, 8, 17, -1);
  ink(ctx, 8);
  ink(ctx, 4.5, collar);
  stud(ctx, 0, 6.5, 4.6, '#a5701f', '#ffe39a', 1.6);
  if (era >= 5) sparkle(ctx, -2, 4, 4, '#ffffff');
  ctx.restore();

  // The basket the cat pops out of, then its paws hooked over the rim.
  const slide = (1 - clamp(rise * 1.8, 0, 1)) * 34 * s;
  place(ctx, art('cat-basket'), FRAMES.catBasket, x, baseY + slide, s);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - 70 * s, baseY - 110 * s, 140 * s, 110 * s + 9);
  ctx.clip();
  ctx.translate(x + buzz, baseY + lift - 1 * s);
  ctx.scale(s, s);
  // A little hello on the way up: the left paw lifts off the rim and waves.
  const hello = clamp((age - 0.7) / 1.8, 0, 1);
  const wave = purr === null ? Math.sin(hello * Math.PI) : 0;
  ctx.save();
  ctx.translate(-17 - wave * 9, -1 - wave * 24);
  ctx.rotate(wave * (-0.35 + Math.sin(age * 13) * 0.4));
  place(ctx, art('cat-paw'), FRAMES.catPaw, 0, -1.5, 1);
  ctx.restore();
  place(ctx, art('cat-paw'), FRAMES.catPaw, 17, -2.5, 1);
  ctx.restore();

  // Hearts while purring.
  if (purr !== null) {
    for (let i = 0; i < 6; i++) {
      const a = purr - i * 0.22;
      if (a <= 0 || a > 1.3) continue;
      const k = a / 1.3;
      const hx = x - 12 * s + Math.sin(i * 2.4) * 22 * s + Math.sin(a * 6 + i) * 5 * s;
      const hy = baseY - 46 * s - k * 64 * s;
      const r = (5 + (i % 3) * 1.6) * s * Math.min(1, a * 6);
      ctx.save();
      ctx.globalAlpha *= 1 - k * k;
      ctx.translate(hx, hy);
      ctx.rotate(Math.sin(a * 5 + i) * 0.25);
      ctx.beginPath();
      ctx.moveTo(0, r);
      ctx.bezierCurveTo(-r * 1.7, -r * 0.1, -r * 0.8, -r * 1.35, 0, -r * 0.45);
      ctx.bezierCurveTo(r * 0.8, -r * 1.35, r * 1.7, -r * 0.1, 0, r);
      paint(ctx, i % 2 ? '#ff5d8a' : '#ff8fb3', 2);
      circle(ctx, -r * 0.45, -r * 0.45, r * 0.2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();
    }
  }
}

export const BUTTERFLY_TIME = 4.2;

const WINGS = ['#4fc3ff', '#ff9a3c', '#d78bff', '#ffe05a'];

/** One butterfly crossing the window; `age` in seconds since the poke. */
export function drawButterfly(ctx: Ctx, win: Rect, s: number, age: number, variant: number): void {
  if (age < 0 || age >= BUTTERFLY_TIME) return;
  const k = age / BUTTERFLY_TIME;
  const dir = variant % 2 ? -1 : 1;
  const path = (p: number): [number, number] => {
    const from = dir > 0 ? win.x - 46 * s : win.x + win.w + 92 * s;
    const to = dir > 0 ? win.x + win.w + 112 * s : win.x - 52 * s;
    const t = p + Math.sin(p * Math.PI * 4) * 0.035;
    return [
      from + (to - from) * t,
      win.y + win.h * (0.62 - 0.32 * p) + Math.sin(p * 17 + variant) * 13 * s + Math.sin(p * 6.5) * 22 * s,
    ];
  };
  const [x, y] = path(k);
  const [ax, ay] = path(Math.min(1, k + 0.012));
  const c1 = WINGS[variant % WINGS.length]!;
  const fade = Math.min(1, Math.min(k, 1 - k) * 9);
  ctx.save();
  ctx.globalAlpha *= fade;
  // Pollen trail.
  for (let i = 1; i <= 9; i++) {
    const p = k - i * 0.022;
    if (p <= 0) break;
    const [tx, ty] = path(p);
    sparkle(ctx, tx + Math.sin(i * 5) * 5 * s, ty + Math.cos(i * 3) * 5 * s, (4.4 - i * 0.36) * s,
      `rgba(255,244,190,${1 - i * 0.09})`);
  }
  glow(ctx, x, y, 30 * s, '255,250,210', 0.45);
  ctx.translate(x, y);
  ctx.rotate(clamp(Math.atan2(ay - y, Math.abs(ax - x)) * 0.5, -0.5, 0.5) * dir + 0.18 * dir);
  ctx.scale(s * 1.12, s * 1.12);
  const flap = 0.22 + 0.78 * Math.abs(Math.sin(age * 15));
  const wing = tinted('wing', c1);
  for (const d of [-1, 1]) {
    ctx.save();
    ctx.scale(d * flap, 1);
    place(ctx, wing, FRAMES.wing, 0, 0, 1);
    ctx.restore();
  }
  rr(ctx, -2.4, -8, 4.8, 18, 2.4);
  paint(ctx, '#3b2a3c', 1.6);
  for (const d of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(d, -8);
    ctx.quadraticCurveTo(d * 3, -15, d * 8, -16);
    ink(ctx, 1.3);
    circle(ctx, d * 8, -16, 1.6);
    ctx.fillStyle = INK;
    ctx.fill();
  }
  ctx.restore();
}
