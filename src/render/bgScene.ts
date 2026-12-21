/**
 * One era composed for one geometry: a cached static painting plus the cheap animated
 * layers on top (sunbeams, lamp, dust motes, leaves, chandeliers, rainbow caustics).
 */
import {
  type Ctx, type Geo, circle, clamp, glow, hGrad, ink, leaf, makeCanvas, oval, paint, poly, rng, rr,
  sparkle, stud, vGrad,
} from './bgPaint';
import { paintBench } from './bgBench';
import { DECOR } from './bgDecor';
import { paintWallAndWindow } from './bgWalls';
import { ERA_PALETTES, type EraPalette } from './palettes';

interface Sprite {
  c: HTMLCanvasElement;
  w: number;
  h: number;
  /** Anchor inside the sprite, in CSS px. */
  ax: number;
  ay: number;
}

function sprite(w: number, h: number, ax: number, ay: number, dpr: number, paintFn: (ctx: Ctx) => void): Sprite {
  const [c, ctx] = makeCanvas(w, h, dpr);
  ctx.translate(ax, ay);
  paintFn(ctx);
  return { c, w, h, ax, ay };
}

function put(ctx: Ctx, sp: Sprite, x: number, y: number, k = 1): void {
  ctx.drawImage(sp.c, x - sp.ax * k, y - sp.ay * k, sp.w * k, sp.h * k);
}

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

// ---------------------------------------------------------------- scene

export class Scene {
  private base: HTMLCanvasElement;
  private rays: Sprite[] = [];
  private lamp: Sprite;
  private halo: Sprite;
  private cone: Sprite | null = null;
  private dot: Sprite;
  private strands: Sprite[] = [];
  private caustic: Sprite | null = null;
  private mini: Sprite | null = null;
  private pal: EraPalette;
  private motes: Array<{ x: number; y: number; ph: number; sp: number; r: number }> = [];

  constructor(readonly geo: Geo, readonly era: number, dpr: number) {
    const g = geo;
    const s = g.s;
    const p = (this.pal = ERA_PALETTES[era]!);

    const [base, ctx] = makeCanvas(g.W, g.H, dpr);
    this.base = base;
    paintWallAndWindow(ctx, g, era);
    DECOR[era]!(ctx, g);
    this.backdrop(ctx);
    paintBench(ctx, g, era);
    this.shading(ctx);

    this.lamp = sprite(130 * s, 110 * s, 65 * s, 56 * s, dpr, (c) => {
      c.scale(s, s);
      LAMP_ART[era]!(c);
    });
    this.halo = sprite(256, 256, 128, 128, 1, (c) => glow(c, 0, 0, 128, p.glow, 0.85));
    this.dot = sprite(32, 32, 16, 16, 1, (c) => {
      glow(c, 0, 0, 16, p.mote, 1);
      if (era === 5) sparkle(c, 0, 0, 14, `rgba(${p.mote},0.95)`);
      else {
        circle(c, 0, 0, 3.4);
        c.fillStyle = `rgba(${p.mote},0.9)`;
        c.fill();
      }
    });
    this.buildRays();
    if (era === 2) {
      // Warm cone from the desk lamp down to the work.
      this.cone = sprite(g.W, Math.min(g.H, g.benchY + 12), 0, 0, 0.5, (c) => {
        const x = g.lamp.x - 8 * s;
        const y = g.lamp.y + 10 * s;
        for (const [spread, a] of [[1.15, 0.08], [0.85, 0.1], [0.55, 0.12]] as const) {
          poly(c, [[x - 24 * s, y - 6 * s], [x + 20 * s, y + 12 * s],
            [g.cx + g.r * 1.25 * spread, g.benchY + 8], [g.cx - g.r * 1.45 * spread, g.benchY + 8]]);
          c.fillStyle = vGrad(c, y, g.benchY + 8, [[0, `rgba(${p.glow},${a * 2})`], [1, `rgba(${p.glow},${a * 0.4})`]]);
          c.fill();
        }
      });
    }
    if (era === 4) this.buildStrands(dpr);
    if (era === 5) this.buildHall(dpr);

    const rand = rng(900 + era);
    const n = g.W < 300 ? 14 : 30;
    for (let i = 0; i < n; i++) {
      this.motes.push({
        x: rand(), y: rand(), ph: rand() * 6.283, sp: 0.35 + rand() * 0.8, r: (1.6 + rand() * 3.4) * s,
      });
    }
  }

  /** A soft pool of shade behind the geode so shells and crystals pop off the wall. */
  private backdrop(ctx: Ctx): void {
    const g = this.geo;
    const a = [0.3, 0.3, 0.26, 0.34, 0.2, 0.4][this.era]!;
    const rgb = this.era === 4 ? '20,70,60' : this.pal.shade;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, g.W, g.backY);
    ctx.clip();
    glow(ctx, g.cx, g.gy - g.r * 0.1, g.r * 1.75, rgb, a);
    ctx.restore();
  }

  /** Lamp light pool and edge darkening, baked into the painting. */
  private shading(ctx: Ctx): void {
    const g = this.geo;
    const p = this.pal;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    glow(ctx, g.lamp.x - 14 * g.s, g.lamp.y + 30 * g.s, (this.era === 0 ? 165 : 130) * g.s, p.glow, 0.34 * p.glowAlpha);
    ctx.restore();
    const cx = this.era === 0 ? g.W * 0.56 : g.W * 0.48;
    const cy = g.gy - g.r * 0.2;
    const far = Math.hypot(Math.max(cx, g.W - cx), Math.max(cy, g.H - cy));
    const v = ctx.createRadialGradient(cx, cy, g.r * (this.era === 0 ? 1.1 : 1.55), cx, cy, far * 1.04);
    v.addColorStop(0, `rgba(${p.shade},0)`);
    v.addColorStop(0.5, `rgba(${p.shade},${p.shadeAlpha * 0.5})`);
    v.addColorStop(1, `rgba(${p.shade},${p.shadeAlpha})`);
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, g.W, g.H);
    // The strips behind the HUD fall into shadow.
    if (g.top > 0) {
      ctx.fillStyle = vGrad(ctx, 0, g.top + 30 * g.s, [[0, `rgba(${p.shade},0.6)`], [1, `rgba(${p.shade},0)`]]);
      ctx.fillRect(0, 0, g.W, g.top + 30 * g.s);
    }
    if (g.H > g.bottom) {
      ctx.fillStyle = vGrad(ctx, g.bottom - 20 * g.s, g.H, [[0, `rgba(${p.shade},0)`], [1, `rgba(${p.shade},0.7)`]]);
      ctx.fillRect(0, g.bottom - 20 * g.s, g.W, g.H - g.bottom + 20 * g.s);
    }
  }

  private buildRays(): void {
    const g = this.geo;
    const s = g.s;
    const p = this.pal;
    const sky = this.era === 4;
    const sets: Array<Array<[x: number, width: number, reach: number]>> = sky
      ? [[[0.02, 34, 0.3], [0.34, 22, 0.66], [0.66, 30, 1.02]], [[0.18, 16, 0.48], [0.5, 26, 0.84], [0.82, 18, 1.14]]]
      : [[[0.06, 20, 0.34], [0.55, 26, 0.72]], [[0.3, 13, 0.55], [0.78, 16, 0.98]]];
    // Only as tall as the beams reach: a full-screen sheet would be blended every frame for nothing.
    const height = Math.min(g.H, g.benchY + 60 * s);
    this.rays = sets.map((beams) => sprite(g.W, height, 0, 0, 0.5, (ctx) => {
      for (const [fx, width, reach] of beams) {
        const x0 = sky ? g.W * fx : g.win.x + g.win.w * fx;
        const y0 = sky ? g.top - 10 : g.win.y + g.win.h * 0.3;
        const x1 = sky ? g.W * reach : g.win.x + g.W * reach * 0.95;
        const y1 = g.benchY + 30 * s;
        for (const [k, a] of [[1.7, 0.07], [1.1, 0.09], [0.55, 0.11]] as const) {
          const w0 = width * s * k * 0.5;
          const w1 = width * s * k * 1.7;
          poly(ctx, [[x0 - w0, y0], [x0 + w0, y0 - w0 * 0.4], [x1 + w1, y1], [x1 - w1, y1 + 8 * s]]);
          const grad = ctx.createLinearGradient(x0, y0, x1, y1);
          grad.addColorStop(0, `rgba(${p.ray},0)`);
          grad.addColorStop(0.18, `rgba(${p.ray},${a * 2.1})`);
          grad.addColorStop(0.65, `rgba(${p.ray},${a})`);
          grad.addColorStop(1, `rgba(${p.ray},0)`);
          ctx.fillStyle = grad;
          ctx.fill();
        }
      }
    }));
  }

  /** Hanging ivy for the conservatory, anchored above the screen edge. */
  private buildStrands(dpr: number): void {
    const s = this.geo.s;
    for (let k = 0; k < 4; k++) {
      const len = [132, 92, 118, 70][k]! * s;
      this.strands.push(sprite(70 * s, len + 40 * s, 35 * s, 6 * s, dpr, (ctx) => {
        const rand = rng(40 + k);
        const at = (t: number): [number, number] => [Math.sin(t * 5 + k) * 7 * s * t, t * len];
        ctx.beginPath();
        for (let i = 0; i <= 16; i++) {
          const [x, y] = at(i / 16);
          if (i) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        ink(ctx, 2.6 * s, '#2b5c37');
        const count = Math.round(len / (9 * s));
        for (let i = 0; i < count; i++) {
          const [x, y] = at((i + 0.5) / count);
          const side = i % 2 ? 1 : -1;
          leaf(ctx, x, y, (12 + rand() * 9) * s, Math.PI / 2 - side * (0.75 + rand() * 0.5),
            ['#3f9050', '#5cae58', '#82c964'][Math.floor(rand() * 3)]!, 1.5);
        }
        const [x, y] = at(1);
        leaf(ctx, x, y, 14 * s, Math.PI / 2, '#82c964', 1.5);
      }));
    }
  }

  private buildHall(dpr: number): void {
    const s = this.geo.s;
    this.mini = sprite(130 * s, 110 * s, 65 * s, 56 * s, dpr, (ctx) => {
      ctx.scale(s * 0.66, s * 0.66);
      chandelierArt(ctx);
    });
    // A soft patch of split light: a spectrum feathered to nothing, with two bright filaments.
    this.caustic = sprite(128, 56, 64, 28, 1, (ctx) => {
      const hues = ['255,90,150', '255,180,80', '245,255,120', '90,255,180', '90,190,255', '185,120,255'];
      const spectrum = ctx.createLinearGradient(0, -20, 14, 20);
      hues.forEach((rgb, i) => spectrum.addColorStop(0.1 + (i / (hues.length - 1)) * 0.8, `rgba(${rgb},0.55)`));
      ctx.fillStyle = spectrum;
      ctx.fillRect(-64, -28, 128, 56);
      ctx.globalCompositeOperation = 'destination-in';
      ctx.save();
      ctx.scale(1, 0.4);
      const mask = ctx.createRadialGradient(0, 0, 4, 0, 0, 62);
      mask.addColorStop(0, 'rgba(0,0,0,1)');
      mask.addColorStop(0.5, 'rgba(0,0,0,0.6)');
      mask.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = mask;
      ctx.fillRect(-64, -70, 128, 140);
      ctx.restore();
      ctx.globalCompositeOperation = 'source-over';
      ctx.lineCap = 'round';
      for (const [dy, len] of [[-4, 30], [5, 20]] as const) {
        ctx.beginPath();
        ctx.moveTo(-len, dy + 2);
        ctx.quadraticCurveTo(-len * 0.3, dy - 6, 2, dy);
        ctx.quadraticCurveTo(len * 0.5, dy + 5, len, dy - 2);
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = 'rgba(255,255,255,0.38)';
        ctx.stroke();
      }
    });
  }

  private caustics(ctx: Ctx, t: number, A: number): void {
    const g = this.geo;
    if (!this.caustic) return;
    ctx.globalCompositeOperation = 'screen';
    const spots: Array<[number, number, number, number]> = [
      [0.12, g.backY - 70 * g.s, 0.8, -0.4], [0.86, g.backY - 44 * g.s, 0.95, 0.5], [0.3, g.backY + 16 * g.s, 1.1, 0.1],
      [0.76, g.benchY + 14 * g.s, 1.15, -0.2], [0.55, g.shelf.y + 36 * g.s, 0.6, 0.3], [0.1, g.frontY + 82 * g.s, 1.2, 0.35],
      [0.92, g.frontY + 66 * g.s, 0.9, -0.5], [0.66, g.win.y + 16 * g.s, 0.7, 0.8], [0.2, g.benchY - 4, 0.75, 0.6],
    ];
    spots.forEach(([fx, y, k, rot], i) => {
      const pulse = 0.5 + 0.5 * Math.sin(t * (0.7 + i * 0.09) + i * 2.1);
      ctx.save();
      ctx.translate(g.W * fx + Math.sin(t * 0.34 + i) * 17 * g.s, y + Math.cos(t * 0.27 + i * 1.7) * 7 * g.s);
      ctx.rotate(rot + Math.sin(t * 0.22 + i) * 0.34);
      ctx.globalAlpha = A * (0.25 + pulse * 0.7);
      put(ctx, this.caustic!, 0, 0, k * g.s * (1 + pulse * 0.22));
      ctx.restore();
    });
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = A;
  }

  private drawLamp(ctx: Ctx, t: number, state: LampState, A: number): void {
    const g = this.geo;
    const s = g.s;
    const era = this.era;
    const p = this.pal;
    const age = state.poked;
    const lit = flicker(age, state.calm);
    let swing = state.calm ? 0 : Math.sin(t * 0.9) * 0.012;
    if (age !== null && age < 3.2) {
      swing += Math.sin(age * 5.4) * Math.exp(-age * 1.25) * (state.calm ? 0.07 : 0.27);
    }
    const { x, y } = g.lamp;
    ctx.save();
    if (era === 2) {
      // Jointed brass arm from a bracket on the right wall; the head nods about its joint.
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
      ctx.translate(x - jx, y - jy);
    } else {
      const py = -30;
      const len = y - py;
      ctx.translate(x, py);
      ctx.rotate(swing * Math.min(1, 150 / len));
      ctx.translate(0, len);
      const top = era === 5 ? -42 * s : era === 0 ? -26 * s : -33 * s;
      ctx.beginPath();
      ctx.moveTo(0, -len);
      if (era === 0) ctx.quadraticCurveTo(3 * s, -len * 0.5, 0, top);
      else ctx.lineTo(0, top);
      if (era === 0 || era === 1) {
        ink(ctx, 4 * s);
        ink(ctx, 1.6 * s, '#6d5a52');
      } else {
        ink(ctx, 4.6 * s);
        ctx.setLineDash([5 * s, 3.4 * s]);
        ink(ctx, 2.4 * s, '#f0c25a');
        ctx.setLineDash([]);
      }
    }
    // Halo, lamp body, hot core.
    const halo = (era === 5 ? 190 : era === 0 ? 150 : 128) * s;
    const breathe = 1 + Math.sin(t * 2.1) * 0.03 + (era === 0 ? Math.sin(t * 13.7) * Math.sin(t * 5.3) * 0.05 : 0);
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = A * clamp(p.glowAlpha * lit * breathe, 0, 1);
    put(ctx, this.halo, 0, 4 * s, (halo * breathe) / 256);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = A;
    put(ctx, this.lamp, 0, 0);
    if (lit < 0.7) {
      ctx.globalAlpha = A * (0.7 - lit);
      oval(ctx, 0, 5 * s, 20 * s, 17 * s);
      ctx.fillStyle = '#1a0f1c';
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = A * clamp(0.55 * lit, 0, 1);
    put(ctx, this.halo, 0, 6 * s, (66 * s) / 256);
    ctx.restore();

    if (age !== null && !state.calm) {
      // Stutter darkens the room for a beat.
      if (lit < 1) {
        ctx.fillStyle = `rgba(${p.shade},${(1 - lit) * 0.3})`;
        ctx.fillRect(0, 0, g.W, g.H);
      }
      // Dust shaken loose.
      if (age < 2.4) {
        const rand = rng(1234);
        ctx.globalCompositeOperation = 'screen';
        for (let i = 0; i < 26; i++) {
          const delay = rand() * 0.45;
          const vx = (rand() - 0.5) * 165 * s;
          const vy = (10 + rand() * 55) * s;
          const size = (1.6 + rand() * 3) * s;
          const a = age - delay;
          if (a <= 0 || a > 1.9) continue;
          const px = x + vx * (1 - Math.exp(-a * 1.7)) + Math.sin(a * 5 + i) * 4 * s;
          const py = y + 8 * s + vy * a + 18 * s * a * a;
          ctx.globalAlpha = A * Math.min(1, a * 6) * (1 - a / 1.9);
          put(ctx, this.dot, px, py, (size * 3.4) / 32);
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = A;
      }
    }
  }

  draw(ctx: Ctx, t: number, lamp: LampState): void {
    const g = this.geo;
    const s = g.s;
    const p = this.pal;
    const A = ctx.globalAlpha;
    const tm = lamp.calm ? t * 0.35 : t;
    ctx.drawImage(this.base, 0, 0, g.W, g.H);

    // Sunbeams breathe in two out-of-phase sheets.
    ctx.globalCompositeOperation = 'screen';
    this.rays.forEach((ray, i) => {
      ctx.globalAlpha = A * p.rayAlpha * (0.72 + 0.28 * Math.sin(tm * (0.55 + i * 0.23) + i * 2.6));
      put(ctx, ray, Math.sin(tm * 0.3 + i * 3) * 4 * s, 0);
    });
    if (this.cone) {
      ctx.globalAlpha = A * clamp(flicker(lamp.poked, lamp.calm), 0, 1);
      put(ctx, this.cone, 0, 0);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = A;

    if (this.era === 5) {
      this.caustics(ctx, tm, A);
      if (this.mini && g.bar) {
        const my = g.top + 66 * s;
        ctx.save();
        ctx.translate(g.shelf.x0 + (g.shelf.x1 - g.shelf.x0) * 0.42, -20);
        ctx.rotate(Math.sin(tm * 0.8 + 2) * 0.014);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, my + 20 - 28 * s);
        ink(ctx, 4 * s);
        ctx.setLineDash([5 * s, 3.4 * s]);
        ink(ctx, 2 * s, '#f0c25a');
        ctx.setLineDash([]);
        put(ctx, this.mini, 0, my + 20);
        ctx.restore();
      }
    }

    this.drawLamp(ctx, tm, lamp, A);

    if (this.strands.length) {
      const anchors = [8, 34, g.W / s - 12, g.W / s - 92];
      this.strands.forEach((strand, i) => {
        ctx.save();
        ctx.translate(anchors[i]! * s, i === 3 ? -6 : -4);
        ctx.rotate(Math.sin(tm * (0.75 + i * 0.13) + i * 1.9) * 0.035);
        put(ctx, strand, 0, i < 2 ? g.top * 0.5 : g.top * 0.25);
        ctx.restore();
      });
      // A few petals drifting down.
      for (let i = 0; i < 5; i++) {
        const k = (tm * (0.035 + i * 0.004) + i * 0.23) % 1;
        const x = g.W * ((i * 0.37 + 0.08) % 1) + Math.sin(tm * 1.1 + i * 2) * 20 * s;
        const y = g.top + k * (g.backY - g.top);
        ctx.globalAlpha = A * Math.min(1, Math.min(k, 1 - k) * 8) * 0.9;
        leaf(ctx, x, y, 8 * s, tm * 1.4 + i, i % 2 ? '#ffb3c6' : '#fff3e0', 1);
      }
      ctx.globalAlpha = A;
    }

    // Twinkles on the hall's crystals.
    if (this.era === 5) {
      for (let i = 0; i < 9; i++) {
        const cyc = (tm * 0.55 + i * 0.37) % 1;
        const rand = rng(50 + i + Math.floor(tm * 0.55 + i * 0.37) * 13);
        const near = i < 5;
        const x = near ? g.lamp.x + (rand() - 0.5) * 90 * s : rand() * g.W;
        const y = near ? g.lamp.y + (rand() - 0.4) * 60 * s : g.top + rand() * (g.backY - g.top);
        sparkle(ctx, x, y, Math.sin(cyc * Math.PI) * 6 * s, '#ffffff');
      }
    }

    // Dust motes drifting through the light.
    const spanY = g.backY + 40 * s - g.top * 0.5;
    ctx.globalCompositeOperation = 'screen';
    for (const m of this.motes) {
      const fx = (m.x + tm * 0.006 * m.sp) % 1;
      const fy = (((m.y - tm * 0.011 * m.sp) % 1) + 1) % 1;
      const x = fx * g.W + Math.sin(tm * 0.6 * m.sp + m.ph) * 14 * s;
      const y = g.top * 0.5 + fy * spanY + Math.cos(tm * 0.4 + m.ph) * 8 * s;
      const edge = Math.min(1, Math.min(fy, 1 - fy) * 7);
      ctx.globalAlpha = A * edge * (0.3 + 0.55 * (0.5 + 0.5 * Math.sin(tm * 1.7 * m.sp + m.ph * 3)));
      put(ctx, this.dot, x, y, (m.r * 3.4) / 32);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = A;
  }
}
