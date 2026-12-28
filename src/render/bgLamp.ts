/** The hanging lamp of each era: swings, stutters and throws off sparks when poked. */
import { type Ctx, type Geo, clamp, glow, hGrad, makeCanvas, oval, paint, rng, rr, sparkle, stud } from './bgPaint';
import { FRAMES, art, place } from './bgArt';
import { type Sprite, put, sprite } from './bgSprite';
import { ERA_PALETTES } from './palettes';

export interface LampState {
  /** Seconds since the lamp was poked, or null. */
  poked: number | null;
  calm: boolean;
  /** Seconds since the bench was last carried to another place: the lamp is still swinging from it. */
  moved?: number;
}

/** Brightness of the lamp: 1 normally, stuttering right after a poke. */
export function flicker(age: number | null, calm: boolean): number {
  if (age === null || age > 1.05 || calm) return 1;
  const steps = [0.1, 1.25, 0.2, 0.15, 1.1, 0.35, 1.3, 1.3, 0.55, 1.2, 1.15, 1.1, 1.05, 1];
  return steps[Math.min(steps.length - 1, Math.floor(age / 0.075))]!;
}

/** Where the cord or chain meets each lamp, above its bulb. */
const HANG = [25, 29, 27, 35, 36, 37];

/** A cord or rod with a lit side, along the current path. */
function cord(ctx: Ctx, w: number, dark: string, body: string, light: string): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [k, color] of [[1, dark], [0.66, body], [0.22, light]] as const) {
    ctx.lineWidth = w * k;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
}

/** A brass clip over the awning rail, for the lamp to hang from (still layer). */
export function paintHook(ctx: Ctx, x: number, y: number, s: number): void {
  rr(ctx, x - 5 * s, y - 4.5 * s, 10 * s, 9 * s, 3 * s);
  paint(ctx, '#d99a24', 1.4);
  ctx.fillStyle = 'rgba(255,240,176,0.8)';
  ctx.fillRect(x - 3 * s, y - 3 * s, 6 * s, 1.6 * s);
}

export class Lamp {
  private halo: Sprite;
  private burst: HTMLCanvasElement;

  /** `rail` is the height of the awning rail it hangs from out of doors; in the room it hangs from the roof. */
  constructor(private readonly g: Geo, private readonly era: number, private readonly rail: number | null = null) {
    this.halo = sprite(160, 236, 80, 64, 1, (c) => {
      const light = ERA_PALETTES[era]!.glow;
      glow(c, 0, 0, 64, light, 0.85);
      // the cone of light it throws, in thin layers so that its edges stay soft; it swings with the lamp
      const fall = c.createLinearGradient(0, 4, 0, 170);
      fall.addColorStop(0, `rgba(${light},0.13)`);
      fall.addColorStop(0.5, `rgba(${light},0.06)`);
      fall.addColorStop(1, `rgba(${light},0)`);
      c.fillStyle = fall;
      for (let i = 0; i < 8; i++) {
        const k = 1 - i / 8;
        c.beginPath();
        c.moveTo(-15 * k, 4);
        c.lineTo(15 * k, 4);
        c.lineTo(78 * k, 170);
        c.lineTo(-78 * k, 170);
        c.closePath();
        c.fill();
      }
    });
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
    // out of doors it is a small light at the edge of the picture
    const s = g.s * (this.rail === null ? 1 : 0.58);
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
    if (state.moved !== undefined && state.moved < 3 && !state.calm) {
      swing += Math.sin(state.moved * 5.6) * Math.exp(-state.moved * 1.5) * 0.3;
    }
    const { x, y } = g.lamp;
    ctx.save();
    if (era === 2 && this.rail === null) {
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
      cord(ctx, 8 * s, '#4a2606', '#d99a24', '#fff0b0');
      stud(ctx, ex, ey, 5.5 * s, '#8a5d18', '#ffe39a', 1.2);
      rr(ctx, g.W - 9 * s, wallY - 14 * s, 14 * s, 28 * s, 4);
      paint(ctx, hGrad(ctx, g.W - 9 * s, g.W + 5 * s, [[0, '#ffe9a6'], [0.5, '#c99436'], [1, '#6a440c']]), 1.2);
      ctx.translate(jx, jy);
      ctx.rotate(swing * 1.3);
      ctx.translate(x - jx, y - jy + drop);
    } else {
      const top = -HANG[era]! * s;
      const py = Math.min(this.rail ?? -30, y + top - 3 * s);
      const len = y - py;
      ctx.translate(x, py);
      ctx.rotate(swing * Math.min(1, 150 / len));
      ctx.translate(0, len + drop);
      ctx.beginPath();
      ctx.moveTo(0, -len);
      if (era === 0) ctx.quadraticCurveTo(3 * s, -len * 0.5, 0, top);
      else ctx.lineTo(0, top);
      if (era < 2) cord(ctx, 3.6 * s, '#1c0c0c', '#5c3a30', '#c49a80');
      else {
        cord(ctx, 4.4 * s, '#4a2606', '#c98c20', '#fff0b0');
        // links
        ctx.setLineDash([1.4 * s, 4.6 * s]);
        ctx.lineWidth = 5 * s;
        ctx.strokeStyle = '#5a3408';
        ctx.stroke();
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
    // The chandelier is by far the largest fitting, so it is hung a size down.
    place(ctx, art(`lamp-${era}`), era === 5 ? FRAMES.chandelier : FRAMES.lamp, 0, 0, era === 5 ? s * 0.82 : s);
    if (lit < 0.7) {
      ctx.globalAlpha = A * (0.7 - lit);
      oval(ctx, 0, 5 * s, 20 * s, 17 * s);
      ctx.fillStyle = '#1f1006';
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
