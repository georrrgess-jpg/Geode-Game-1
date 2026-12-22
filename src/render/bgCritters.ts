/** Hidden delights: the peeking workshop cat and the window butterfly. */
import { INK } from '../shared/theme';
import {
  type Ctx, type Rect, circle, clamp, glow, ink, oval, paint, poly, rng, rr, sparkle, stud,
} from './bgPaint';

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

const FUR = '#f29a45';
const FUR_DARK = '#c4651f';
const CREAM_FUR = '#fff0d4';

function paw(ctx: Ctx, x: number, y: number): void {
  rr(ctx, x - 9, y - 10, 18, 17, 8.5);
  paint(ctx, CREAM_FUR, 2.4);
  for (const d of [-3, 3]) {
    ctx.beginPath();
    ctx.moveTo(x + d, y + 6);
    ctx.lineTo(x + d, y);
    ink(ctx, 1.4);
  }
}

function basket(ctx: Ctx): void {
  poly(ctx, [[-33, 1], [33, 1], [27, 30], [-27, 30]]);
  paint(ctx, '#a8702f', 2.8);
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 7; i++) {
      rr(ctx, -28 + i * 8 + (row % 2) * 4 - 2, 7 + row * 7.5, 7, 5.5, 2.5);
      ctx.fillStyle = (i + row) % 2 ? '#c99248' : '#8a561f';
      ctx.fill();
    }
  }
  rr(ctx, -37, -3, 74, 11, 5.5);
  paint(ctx, '#d9a45a', 2.8);
  ctx.strokeStyle = 'rgba(100,58,18,0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = -30; i <= 28; i += 9) {
    ctx.moveTo(i, -2);
    ctx.lineTo(i + 5, 7);
  }
  ctx.stroke();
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
  ctx.beginPath();
  ctx.moveTo(-18, 10);
  ctx.bezierCurveTo(-46, 6, -36, -20, -37 + flick * 7, -34 - flick * 2);
  ink(ctx, 13);
  ink(ctx, 8.5, FUR);
  ctx.beginPath();
  ctx.moveTo(-36 + flick * 6, -29);
  ctx.lineTo(-37 + flick * 7, -34 - flick * 2);
  ink(ctx, 8.5, CREAM_FUR);

  // Shoulders.
  oval(ctx, 0, 8, 25, 22);
  paint(ctx, FUR, 2.8);

  ctx.save();
  ctx.translate(0, -22);
  const tilt = purr !== null ? Math.sin(purr * 4) * 0.13 : Math.sin(time * 0.9) * 0.05;
  ctx.rotate(tilt);
  // Ears, one of which twitches now and then.
  const twitch = time % 3.7 < 0.18 ? 0.16 : 0;
  for (const d of [-1, 1]) {
    ctx.save();
    ctx.scale(d, 1);
    ctx.translate(16, -14);
    ctx.rotate(d > 0 ? twitch : 0);
    ctx.beginPath();
    ctx.moveTo(-11, -1);
    ctx.quadraticCurveTo(0, -26, 8, -18);
    ctx.quadraticCurveTo(12, -8, 9, 9);
    ctx.closePath();
    paint(ctx, FUR, 2.8);
    ctx.beginPath();
    ctx.moveTo(-5, -3);
    ctx.quadraticCurveTo(1, -18, 6, -13);
    ctx.quadraticCurveTo(8, -5, 6, 3);
    ctx.closePath();
    ctx.fillStyle = '#ff9fae';
    ctx.fill();
    ctx.restore();
  }
  // Head.
  ctx.beginPath();
  ctx.moveTo(0, -23);
  ctx.bezierCurveTo(19, -23, 27, -9, 28, 2);
  ctx.lineTo(33, 8);
  ctx.lineTo(25, 9);
  ctx.bezierCurveTo(22, 21, 11, 23, 0, 23);
  ctx.bezierCurveTo(-11, 23, -22, 21, -25, 9);
  ctx.lineTo(-33, 8);
  ctx.lineTo(-28, 2);
  ctx.bezierCurveTo(-27, -9, -19, -23, 0, -23);
  ctx.closePath();
  const g = ctx.createRadialGradient(-9, -12, 3, 0, 0, 34);
  g.addColorStop(0, '#ffc47a');
  g.addColorStop(0.5, FUR);
  g.addColorStop(1, '#da7a2c');
  paint(ctx, g, 2.8);
  // Tabby stripes.
  ctx.fillStyle = FUR_DARK;
  for (const [sx, w, h] of [[-8, 2.6, 8], [0, 3, 11], [8, 2.6, 8]] as const) {
    poly(ctx, [[sx - w, -21.5], [sx + w, -21.5], [sx, -21.5 + h]]);
    ctx.fill();
  }
  for (const d of [-1, 1]) {
    poly(ctx, [[d * 27, -3], [d * 18, -1], [d * 27, 1]]);
    ctx.fill();
  }
  // Muzzle.
  oval(ctx, -6.5, 10, 9, 7.5);
  ctx.fillStyle = CREAM_FUR;
  ctx.fill();
  oval(ctx, 6.5, 10, 9, 7.5);
  ctx.fill();
  // Eyes.
  const blink = time % 3.1 < 0.13;
  for (const d of [-1, 1]) {
    const ex = d * 11.5;
    if (purr !== null || blink) {
      ctx.beginPath();
      if (purr !== null) ctx.arc(ex, 1, 5.5, Math.PI * 1.1, Math.PI * 1.9);
      else ctx.arc(ex, -4, 6, Math.PI * 0.2, Math.PI * 0.8);
      ink(ctx, 2.6);
    } else {
      oval(ctx, ex, -1, 6.2, 7);
      paint(ctx, '#a6e05a', 2);
      oval(ctx, ex + Math.sin(time * 0.7) * 1.2, -0.5, 3.6, 5.6);
      ctx.fillStyle = INK;
      ctx.fill();
      circle(ctx, ex - 1.8, -3.6, 2.1);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      circle(ctx, ex + 2, 2.2, 1);
      ctx.fill();
    }
  }
  if (purr !== null) {
    ctx.fillStyle = 'rgba(255,90,120,0.45)';
    for (const d of [-1, 1]) {
      oval(ctx, d * 18, 8, 5, 3);
      ctx.fill();
    }
  }
  poly(ctx, [[-3, 5.5], [3, 5.5], [0, 8.8]]);
  paint(ctx, '#ff7f92', 1.3);
  ctx.beginPath();
  ctx.moveTo(-6, 12);
  ctx.quadraticCurveTo(-3, 15.5, 0, 11);
  ctx.quadraticCurveTo(3, 15.5, 6, 12);
  ink(ctx, 1.6);
  for (const d of [-1, 1]) {
    for (const k of [-1, 0, 1]) {
      ctx.beginPath();
      ctx.moveTo(d * 14, 9 + k * 2.5);
      ctx.quadraticCurveTo(d * 25, 8 + k * 4, d * 36, 9 + k * 6);
      ink(ctx, 1, 'rgba(255,255,255,0.9)');
    }
  }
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
  ctx.save();
  ctx.translate(x, baseY + slide);
  ctx.scale(s, s);
  basket(ctx);
  ctx.restore();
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
  paw(ctx, 0, 0);
  ctx.restore();
  paw(ctx, 17, -1);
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

const WINGS: Array<[string, string]> = [
  ['#4fc3ff', '#1f6fd8'], ['#ff9a3c', '#e0501f'], ['#d78bff', '#8b3fd6'], ['#ffe05a', '#f0a018'],
];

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
  const [c1, c2] = WINGS[variant % WINGS.length]!;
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
  for (const d of [-1, 1]) {
    ctx.save();
    ctx.scale(d * flap, 1);
    ctx.beginPath();
    ctx.moveTo(1, -2);
    ctx.bezierCurveTo(6, -22, 25, -20, 20, -6);
    ctx.bezierCurveTo(18, 0, 9, 1, 1, 0);
    paint(ctx, c1, 2);
    ctx.beginPath();
    ctx.moveTo(1, 1);
    ctx.bezierCurveTo(14, -1, 19, 12, 10, 15);
    ctx.bezierCurveTo(4, 16, 2, 8, 1, 3);
    paint(ctx, c2, 2);
    circle(ctx, 13, -10, 3.4);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fill();
    circle(ctx, 9, 8, 2.2);
    ctx.fill();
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
