/** The hanging lamp of each era: swings, stutters and throws off sparks when poked. */
import {
  type Ctx, type Geo, circle, clamp, glow, hGrad, ink, makeCanvas, oval, paint, poly, rng, rr, sparkle, stud,
} from './bgPaint';
import { type Sprite, put, sprite } from './bgSprite';
import { ERA_PALETTES } from './palettes';

export interface LampState {
  /** Seconds since the lamp was poked, or null. */
  poked: number | null;
  calm: boolean;
}

/** Brightness of the lamp: 1 normally, stuttering right after a poke. */
export function flicker(age: number | null, calm: boolean): number {
  if (age === null || age > 1.05 || calm) return 1;
  const steps = [0.1, 1.25, 0.2, 0.15, 1.1, 0.35, 1.3, 1.3, 0.55, 1.2, 1.15, 1.1, 1.05, 1];
  return steps[Math.min(steps.length - 1, Math.floor(age / 0.075))]!;
}

// ---------------------------------------------------------------- lamp art (origin = bulb)

function bulbArt(ctx: Ctx): void {
  rr(ctx, -7, -27, 14, 13, 3);
  paint(ctx, hGrad(ctx, -7, 7, [[0, '#b9b2a8'], [1, '#4d4743']]), 2.2);
  ctx.strokeStyle = 'rgba(30,20,20,0.55)';
  ctx.lineWidth = 1;
  for (const y of [-23, -19]) {
    ctx.beginPath();
    ctx.moveTo(-6, y);
    ctx.lineTo(6, y + 1.5);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-6, -15);
  ctx.bezierCurveTo(-8, -7, -17, -5, -16, 5);
  ctx.bezierCurveTo(-15, 23, 15, 23, 16, 5);
  ctx.bezierCurveTo(17, -5, 8, -7, 6, -15);
  ctx.closePath();
  const g = ctx.createRadialGradient(0, 4, 1, 0, 3, 19);
  g.addColorStop(0, '#fffdf0');
  g.addColorStop(0.5, '#ffd37a');
  g.addColorStop(1, '#e8872c');
  paint(ctx, g, 2.4);
  ctx.beginPath();
  ctx.moveTo(-4, -13);
  ctx.lineTo(-5, 3);
  ctx.lineTo(-2, -1);
  ctx.lineTo(1, 5);
  ctx.lineTo(3, 0);
  ctx.lineTo(5, 3);
  ctx.lineTo(4, -13);
  ink(ctx, 1.2, 'rgba(150,70,20,0.85)');
  ctx.beginPath();
  ctx.arc(0, 3, 11.5, Math.PI * 0.95, Math.PI * 1.35);
  ink(ctx, 2.6, 'rgba(255,255,255,0.85)');
}

function pendantArt(ctx: Ctx): void {
  // Enamel pendant.
  oval(ctx, 0, 11, 12, 9);
  paint(ctx, '#fff3c4', 2);
  rr(ctx, -6, -33, 12, 11, 3);
  paint(ctx, hGrad(ctx, -6, 6, [[0, '#ffe39a'], [1, '#8a5d18']]), 2.2);
  ctx.beginPath();
  ctx.moveTo(-7, -24);
  ctx.bezierCurveTo(-10, -10, -30, -10, -33, 10);
  ctx.lineTo(33, 10);
  ctx.bezierCurveTo(30, -10, 10, -10, 7, -24);
  ctx.closePath();
  paint(ctx, hGrad(ctx, -33, 33, [[0, '#6fd3c0'], [0.35, '#2b9a8c'], [1, '#0f4a48']]), 2.8);
  rr(ctx, -35, 7, 70, 7, 3.5);
  paint(ctx, hGrad(ctx, -35, 35, [[0, '#f6fff8'], [1, '#8fb4a8']]), 2.2);
  ctx.beginPath();
  ctx.moveTo(-24, 2);
  ctx.quadraticCurveTo(-21, -9, -9, -15);
  ink(ctx, 3.4, 'rgba(255,255,255,0.65)');
}

function deskHeadArt(ctx: Ctx): void {
  ctx.save();
  ctx.rotate(0.46);
  oval(ctx, 0, 11, 19, 8);
  paint(ctx, '#fff0b8', 2);
  ctx.beginPath();
  ctx.moveTo(-10, -20);
  ctx.bezierCurveTo(-24, -15, -27, 0, -28, 11);
  ctx.quadraticCurveTo(0, 3, 28, 11);
  ctx.bezierCurveTo(27, 0, 24, -15, 10, -20);
  ctx.closePath();
  paint(ctx, hGrad(ctx, -28, 28, [[0, '#fff0b4'], [0.35, '#d9a441'], [1, '#76500f']]), 2.8);
  rr(ctx, -8, -27, 16, 9, 4);
  paint(ctx, hGrad(ctx, -8, 8, [[0, '#ffe39a'], [1, '#8a5d18']]), 2.2);
  ctx.beginPath();
  ctx.moveTo(-20, 1);
  ctx.quadraticCurveTo(-18, -11, -8, -15);
  ink(ctx, 3, 'rgba(255,255,255,0.75)');
  ctx.restore();
}

function velvetShadeArt(ctx: Ctx): void {
  stud(ctx, 0, -35, 5, '#a5701f', '#fff0b4', 2);
  ctx.beginPath();
  ctx.moveTo(-12, -30);
  ctx.quadraticCurveTo(-18, -4, -34, 8);
  ctx.lineTo(34, 8);
  ctx.quadraticCurveTo(18, -4, 12, -30);
  ctx.closePath();
  paint(ctx, hGrad(ctx, -34, 34, [[0, '#d63c5c'], [0.4, '#a31d3c'], [1, '#540a20']]), 2.8);
  for (const k of [-0.55, 0, 0.55]) {
    ctx.beginPath();
    ctx.moveTo(k * 13, -29);
    ctx.quadraticCurveTo(k * 18, -6, k * 33, 7);
    ink(ctx, 2.6);
    ink(ctx, 1.4, '#f2ca66');
  }
  rr(ctx, -35, 6, 70, 5, 2);
  paint(ctx, '#e6b64c', 2);
  rr(ctx, -14, -32, 28, 5, 2);
  paint(ctx, '#e6b64c', 2);
  for (let x = -30; x <= 30; x += 6) {
    ctx.beginPath();
    ctx.moveTo(x, 11);
    ctx.lineTo(x, 18);
    ink(ctx, 2.6);
    ink(ctx, 1.4, '#f2ca66');
    circle(ctx, x, 20, 2.3);
    paint(ctx, '#ffdf8a', 1);
  }
}

function lanternArt(ctx: Ctx): void {
  poly(ctx, [[-19, -15], [19, -15], [14, 20], [-14, 20]]);
  const g = ctx.createRadialGradient(0, 3, 1, 0, 3, 24);
  g.addColorStop(0, '#fffdf0');
  g.addColorStop(0.55, '#ffd98a');
  g.addColorStop(1, '#e79a3c');
  paint(ctx, g, 2.6);
  for (const x of [-7, 7]) {
    ctx.beginPath();
    ctx.moveTo(x * 1.25, -14);
    ctx.lineTo(x * 0.9, 19);
    ink(ctx, 3.6);
    ink(ctx, 1.6, '#d6a94a');
  }
  poly(ctx, [[-24, -14], [-7, -30], [7, -30], [24, -14]]);
  paint(ctx, hGrad(ctx, -24, 24, [[0, '#ffe9a6'], [0.4, '#d6a94a'], [1, '#7f551a']]), 2.6);
  stud(ctx, 0, -33, 4.5, '#a5701f', '#fff0b4', 2);
  rr(ctx, -17, 18, 34, 7, 3);
  paint(ctx, hGrad(ctx, -17, 17, [[0, '#ffe9a6'], [1, '#8a5d18']]), 2.2);
  stud(ctx, 0, 29, 3.6, '#a5701f', '#fff0b4', 1.8);
  sparkle(ctx, -9, -6, 5, '#ffffff');
}

/** Tiered prism chandelier; origin at its middle. */
function chandelierArt(ctx: Ctx): void {
  const prism = (x: number, y: number, len: number, color: string): void => {
    ctx.beginPath();
    ctx.moveTo(x, y - 4);
    ctx.lineTo(x, y);
    ink(ctx, 1.4, '#f0c25a');
    poly(ctx, [[x, y], [x + 3.6, y + len * 0.38], [x, y + len], [x - 3.6, y + len * 0.38]]);
    paint(ctx, color, 1.4);
    poly(ctx, [[x, y + 1], [x - 2.6, y + len * 0.38], [x, y + len - 2]]);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fill();
  };
  const tints = ['#8fe8ff', '#d9a8ff', '#ffb8e4', '#fff0a8', '#a8ffd9'];
  const flame = (x: number, y: number): void => {
    rr(ctx, x - 2.4, y - 10, 4.8, 10, 1.5);
    paint(ctx, '#fff8e8', 1.3);
    ctx.beginPath();
    ctx.moveTo(x, y - 21);
    ctx.quadraticCurveTo(x + 5, y - 13, x, y - 10);
    ctx.quadraticCurveTo(x - 5, y - 13, x, y - 21);
    paint(ctx, '#ffe08a', 1.2);
  };
  const gold = hGrad(ctx, -48, 48, [[0, '#fff3bd'], [0.35, '#f0c25a'], [1, '#8f611a']]);
  rr(ctx, -2.5, -46, 5, 62, 2);
  paint(ctx, gold, 1.8);
  stud(ctx, 0, -40, 6, '#a5701f', '#fff3bd', 1.8);
  for (const d of [-1, 1]) {
    for (const [len, y] of [[44, -6], [25, -12]] as const) {
      ctx.beginPath();
      ctx.moveTo(0, 2);
      ctx.bezierCurveTo(d * len * 0.35, 22, d * len * 0.95, 14, d * len, y);
      ink(ctx, 5.5);
      ink(ctx, 2.8, '#f0c25a');
      oval(ctx, d * len, y, 6.5, 2.6);
      paint(ctx, '#f0c25a', 1.6);
      flame(d * len, y - 1);
    }
  }
  oval(ctx, 0, 3, 22, 6);
  paint(ctx, gold, 2.2);
  [-44, -31, -18, -6, 6, 18, 31, 44].forEach((x, i) => {
    const y = 16 - Math.abs(x) * 0.22 + (Math.abs(x) > 30 ? 4 : 0);
    prism(x, y, 15 + (i % 3) * 4, tints[i % tints.length]!);
  });
  prism(0, 22, 27, '#bfe4ff');
  for (let i = -4; i <= 4; i++) {
    circle(ctx, i * 6, 10 + (1 - (i * i) / 16) * 9, 2.2);
    paint(ctx, '#e8f8ff', 1);
  }
  sparkle(ctx, -18, 14, 5, '#ffffff');
  sparkle(ctx, 25, -20, 4, '#ffffff');
}

const LAMP_ART = [bulbArt, pendantArt, deskHeadArt, velvetShadeArt, lanternArt, chandelierArt];

export class Lamp {
  private art: Sprite;
  private halo: Sprite;
  private burst: HTMLCanvasElement;

  constructor(private readonly g: Geo, private readonly era: number, dpr: number) {
    const s = g.s;
    this.art = sprite(130 * s, 110 * s, 65 * s, 56 * s, dpr, (c) => {
      // The chandelier is by far the largest fitting, so it is hung a size down.
      const k = era === 5 ? s * 0.82 : s;
      c.scale(k, k);
      LAMP_ART[era]!(c);
    });
    this.halo = sprite(128, 128, 64, 64, 1, (c) => glow(c, 0, 0, 64, ERA_PALETTES[era]!.glow, 0.85));
    const [burst, b] = makeCanvas(128, 128, 1);
    b.translate(64, 64);
    const grad = b.createRadialGradient(0, 0, 10, 0, 0, 64);
    grad.addColorStop(0, 'rgba(255,246,205,0.9)');
    grad.addColorStop(1, 'rgba(255,220,130,0)');
    b.fillStyle = grad;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const w = i % 2 ? 0.07 : 0.13;
      b.beginPath();
      b.moveTo(0, 0);
      b.arc(0, 0, i % 2 ? 46 : 64, a - w, a + w);
      b.closePath();
      b.fill();
    }
    this.burst = burst;
  }

  draw(ctx: Ctx, t: number, state: LampState, A: number): void {
    const g = this.g;
    const s = g.s;
    const era = this.era;
    const p = ERA_PALETTES[era]!;
    const age = state.poked;
    const lit = flicker(age, state.calm);
    let swing = state.calm ? 0 : Math.sin(t * 0.9) * 0.018;
    let drop = 0;
    if (age !== null && age < 3.4) {
      const k = Math.exp(-age * 1.15);
      swing += Math.sin(age * 5.6) * k * (state.calm ? 0.06 : 0.34);
      if (!state.calm) drop = Math.sin(age * 17) * Math.exp(-age * 4.5) * 7 * s;
    }
    const { x, y } = g.lamp;
    ctx.save();
    if (era === 2) {
      // Jointed brass arm from a bracket on the right post; the head nods about its joint.
      const jx = x + 10 * s;
      const jy = y - 27 * s;
      const ex = x + 34 * s;
      const ey = y - 56 * s;
      const wallX = g.W + 6;
      const wallY = y - 24 * s;
      ctx.beginPath();
      ctx.moveTo(wallX, wallY);
      ctx.lineTo(ex, ey);
      ctx.lineTo(jx, jy);
      ink(ctx, 8 * s);
      ink(ctx, 4.4 * s, '#d9a441');
      stud(ctx, ex, ey, 5.5 * s, '#8a5d18', '#ffe39a', 2);
      rr(ctx, g.W - 9 * s, wallY - 14 * s, 14 * s, 28 * s, 4);
      paint(ctx, '#c99436', 2.2);
      ctx.translate(jx, jy);
      ctx.rotate(swing * 1.3);
      ctx.translate(x - jx, y - jy + drop);
    } else {
      const py = -30;
      const len = y - py;
      ctx.translate(x, py);
      ctx.rotate(swing * Math.min(1, 150 / len));
      ctx.translate(0, len + drop);
      const top = era === 5 ? -34 * s : era === 0 ? -26 * s : -33 * s;
      ctx.beginPath();
      ctx.moveTo(0, -len);
      if (era === 0) ctx.quadraticCurveTo(3 * s, -len * 0.5, 0, top);
      else ctx.lineTo(0, top);
      if (era < 2) {
        ink(ctx, 4 * s);
        ink(ctx, 1.6 * s, '#8a7266');
      } else {
        ink(ctx, 4.6 * s);
        ctx.setLineDash([5 * s, 3.4 * s]);
        ink(ctx, 2.4 * s, '#f0c25a');
        ctx.setLineDash([]);
      }
    }
    // Halo, lamp body, hot core.
    const halo = (era === 5 ? 180 : era === 0 ? 144 : 124) * s;
    const breathe = 1 + Math.sin(t * 2.1) * 0.035 + (era === 0 ? Math.sin(t * 13.7) * Math.sin(t * 5.3) * 0.06 : 0);
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = A * clamp(p.glowAlpha * lit * breathe, 0, 1);
    put(ctx, this.halo, 0, 4 * s, (halo * breathe) / 128);
    ctx.globalCompositeOperation = 'source-over';
    if (age !== null && age < 0.9 && !state.calm) {
      const k = age / 0.9;
      const size = (70 + 90 * k) * s;
      ctx.save();
      ctx.translate(0, 4 * s);
      ctx.rotate(age * 1.6);
      ctx.globalAlpha = A * (1 - k) * 0.85;
      ctx.drawImage(this.burst, -size / 2, -size / 2, size, size);
      ctx.restore();
    }
    ctx.globalAlpha = A;
    put(ctx, this.art, 0, 0);
    if (lit < 0.7) {
      ctx.globalAlpha = A * (0.7 - lit);
      oval(ctx, 0, 5 * s, 20 * s, 17 * s);
      ctx.fillStyle = '#1a0f1c';
      ctx.fill();
    }
    ctx.restore();

    if (age !== null && !state.calm) this.shake(ctx, age, lit, A);
  }

  /** The room dims for a beat and sparks and dust come loose. */
  private shake(ctx: Ctx, age: number, lit: number, A: number): void {
    const g = this.g;
    const s = g.s;
    const { x, y } = g.lamp;
    if (lit < 1) {
      ctx.fillStyle = `rgba(${ERA_PALETTES[this.era]!.shade},${(1 - lit) * 0.28})`;
      ctx.fillRect(0, 0, g.W, g.H);
    }
    if (age >= 2.4) return;
    const rand = rng(1234);
    for (let i = 0; i < 24; i++) {
      const delay = rand() * 0.45;
      const vx = (rand() - 0.5) * 180 * s;
      const vy = (10 + rand() * 60) * s;
      const size = (2 + rand() * 3.4) * s;
      const a = age - delay;
      if (a <= 0 || a > 1.9) continue;
      const px = x + vx * (1 - Math.exp(-a * 1.7)) + Math.sin(a * 5 + i) * 4 * s;
      const py = y + 8 * s + vy * a + 22 * s * a * a;
      ctx.globalAlpha = A * Math.min(1, a * 6) * (1 - a / 1.9);
      sparkle(ctx, px, py, size * (1 + 0.3 * Math.sin(a * 20 + i)), i % 3 ? '#ffe7a0' : '#ffffff');
    }
    ctx.globalAlpha = A;
  }
}
