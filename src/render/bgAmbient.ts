/** Gentle life in each era: what moves outside the window and what stirs in the room. */
import {
  type Ctx, type Geo, circle, clamp, glow, ink, leaf, makeCanvas, oval, paint, rng, sparkle,
} from './bgPaint';
import { clockCentre, flames, itemScale, shelfCrystal, slots } from './bgDecor';
import { type Sprite, put, sprite } from './bgSprite';
import { ERA_PALETTES } from './palettes';

const frac = (v: number): number => v - Math.floor(v);

export class Ambient {
  private dot: Sprite;
  private cloud: Sprite;
  private flame: Sprite;
  private halo: Sprite;
  private strands: Sprite[] = [];
  private crystals: Sprite[] = [];
  private motes: Array<{ x: number; y: number; ph: number; sp: number; r: number }> = [];

  constructor(private readonly g: Geo, private readonly era: number, dpr: number) {
    const s = g.s;
    const p = ERA_PALETTES[era]!;
    this.dot = sprite(32, 32, 16, 16, 1, (c) => {
      glow(c, 0, 0, 16, p.mote, 1);
      if (era === 5) sparkle(c, 0, 0, 14, `rgba(${p.mote},0.95)`);
      else {
        circle(c, 0, 0, 3.4);
        c.fillStyle = `rgba(${p.mote},0.9)`;
        c.fill();
      }
    });
    this.cloud = sprite(80, 36, 40, 18, dpr, (c) => {
      const [cv, k] = makeCanvas(80, 36, dpr);
      k.fillStyle = '#ffffff';
      for (const [x, y, rx, ry] of [[24, 23, 18, 9], [40, 17, 18, 13], [56, 23, 19, 9], [40, 25, 26, 7]] as const) {
        oval(k, x, y, rx, ry);
        k.fill();
      }
      c.drawImage(cv, -40, -18, 80, 36);
    });
    this.flame = sprite(20, 30, 10, 24, dpr, (c) => {
      c.beginPath();
      c.moveTo(0, -19);
      c.bezierCurveTo(4, -12, 7, -8, 6, -3);
      c.bezierCurveTo(5, 4, -5, 4, -6, -3);
      c.bezierCurveTo(-7, -8, -3, -11, 0, -19);
      paint(c, '#ffb13c', 1.4);
      oval(c, 0, -3, 2.8, 5.4);
      c.fillStyle = '#fff6c8';
      c.fill();
    });
    this.halo = sprite(64, 64, 32, 32, 1, (c) => glow(c, 0, 0, 32, era === 5 ? '170,190,255' : '255,190,90', 0.75));
    if (era === 4) this.buildStrands(dpr);
    if (era === 5) {
      for (let i = 0; i < 3; i++) this.crystals.push(sprite(44, 50, 22, 42, dpr, (c) => shelfCrystal(c, i)));
    }
    const rand = rng(900 + era);
    const n = g.W < 300 ? 8 : 16;
    for (let i = 0; i < n; i++) {
      this.motes.push({ x: rand(), y: rand(), ph: rand() * 6.283, sp: 0.35 + rand() * 0.8, r: (1.4 + rand() * 2.8) * s });
    }
  }

  private buildStrands(dpr: number): void {
    const s = this.g.s;
    for (let k = 0; k < 3; k++) {
      const len = [96, 62, 78][k]! * s;
      this.strands.push(sprite(60 * s, len + 30 * s, 30 * s, 4 * s, dpr, (ctx) => {
        const rand = rng(40 + k);
        const at = (t: number): [number, number] => [Math.sin(t * 5 + k) * 6 * s * t, t * len];
        ctx.beginPath();
        for (let i = 0; i <= 14; i++) {
          const [x, y] = at(i / 14);
          if (i) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        ink(ctx, 2.4 * s, '#2b5c37');
        const count = Math.round(len / (9 * s));
        for (let i = 0; i < count; i++) {
          const [x, y] = at((i + 0.5) / count);
          const side = i % 2 ? 1 : -1;
          leaf(ctx, x, y, (10 + rand() * 8) * s, Math.PI / 2 - side * (0.75 + rand() * 0.5),
            ['#3f9050', '#5cae58', '#82c964'][Math.floor(rand() * 3)]!, 1.4);
        }
        const [x, y] = at(1);
        leaf(ctx, x, y, 12 * s, Math.PI / 2, '#82c964', 1.4);
      }));
    }
  }

  // ------------------------------------------------------------ outside the window

  /** Moving scenery behind the glazing; the caller clips to the glass. */
  outside(ctx: Ctx, t: number, A: number): void {
    const r = this.g.win;
    const s = this.g.s;
    const era = this.era;
    const drift = (speed: number, offset: number): number => r.x - 40 * s + frac(t * speed + offset) * (r.w + 80 * s);
    if (era === 0 || era === 2) {
      // Chimney smoke.
      const x = r.x + r.w * (era === 0 ? 0.83 : 0.3);
      const y = r.y + r.h * (era === 0 ? 0.65 : 0.62);
      for (let i = 0; i < 4; i++) {
        const k = frac(t * 0.14 + i / 4);
        ctx.globalAlpha = A * Math.sin(k * Math.PI) * 0.38;
        circle(ctx, x + k * 16 * s + Math.sin(k * 7 + i) * 3 * s, y - k * 42 * s, (3 + k * 7) * s);
        ctx.fillStyle = era === 0 ? '#c9a2b0' : '#fff2dd';
        ctx.fill();
      }
    }
    if (era === 1 || era === 4 || era === 3) {
      ctx.globalAlpha = A * (era === 3 ? 0.18 : 0.85);
      put(ctx, this.cloud, drift(0.016, 0.3), r.y + r.h * 0.3, s);
      ctx.globalAlpha = A * (era === 3 ? 0.14 : 0.6);
      put(ctx, this.cloud, drift(0.011, 0.75), r.y + r.h * 0.47, s * 0.62);
    }
    ctx.globalAlpha = A;
    if (era <= 2) {
      // A small flock now and then.
      const k = frac(t / 11 + 0.55) * 2.6;
      if (k < 1) {
        for (let i = 0; i < 3; i++) {
          const x = r.x - 14 * s + (r.w + 44 * s) * k - i * 11 * s;
          const y = r.y + r.h * (0.34 - 0.1 * k) + (i % 2) * 7 * s + Math.sin(t * 3 + i) * 2 * s;
          const flap = Math.sin(t * 11 + i * 2) * 3 * s;
          ctx.beginPath();
          ctx.moveTo(x - 5 * s, y - flap);
          ctx.quadraticCurveTo(x - 2 * s, y - 2 * s, x, y);
          ctx.quadraticCurveTo(x + 2 * s, y - 2 * s, x + 5 * s, y - flap);
          ink(ctx, 1.6 * s, 'rgba(45,25,50,0.85)');
        }
      }
    }
    if (era === 2) {
      // A hot-air balloon drifting over the roofs.
      const x = drift(0.009, 0.62);
      const y = r.y + r.h * 0.26 + Math.sin(t * 0.6) * 4 * s;
      oval(ctx, x, y, 9 * s, 11 * s);
      paint(ctx, '#d9534a', 1.4);
      oval(ctx, x, y, 3.6 * s, 11 * s);
      ctx.fillStyle = '#ffe08a';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x - 4 * s, y + 10 * s);
      ctx.lineTo(x - 2.4 * s, y + 16 * s);
      ctx.moveTo(x + 4 * s, y + 10 * s);
      ctx.lineTo(x + 2.4 * s, y + 16 * s);
      ink(ctx, 1);
      ctx.fillStyle = '#6b3a22';
      ctx.fillRect(x - 3 * s, y + 16 * s, 6 * s, 4.5 * s);
    }
    if (era === 3 || era === 5) {
      const rand = rng(61);
      for (let i = 0; i < 6; i++) {
        const x = r.x + r.w * (0.1 + rand() * 0.8);
        const y = r.y + r.h * (0.08 + rand() * 0.55);
        const k = Math.max(0, Math.sin(t * (1.1 + rand()) + i * 2.3));
        sparkle(ctx, x, y, k * k * 4.6 * s, '#ffffff');
      }
      // A shooting star.
      const k = frac(t / 7.3 + 0.2) * 7;
      if (k < 1) {
        const x = r.x + r.w * (0.95 - k * 0.75);
        const y = r.y + r.h * (0.08 + k * 0.34);
        ctx.globalAlpha = A * Math.sin(k * Math.PI);
        ctx.beginPath();
        ctx.moveTo(x + 22 * s, y - 10 * s);
        ctx.lineTo(x, y);
        ink(ctx, 1.8 * s, '#e8f4ff');
        sparkle(ctx, x, y, 4.5 * s, '#ffffff');
        ctx.globalAlpha = A;
      }
    }
    if (era === 5) {
      // Aurora ribbons.
      for (const [dy, color, ph] of [[0.3, 'rgba(110,255,215,0.34)', 0], [0.44, 'rgba(225,130,255,0.3)', 2.4]] as const) {
        ctx.beginPath();
        for (let i = 0; i <= 10; i++) {
          const x = r.x + (r.w * i) / 10;
          const y = r.y + r.h * dy + Math.sin(i * 0.7 + t * 0.6 + ph) * r.h * 0.06 - i * r.h * 0.01;
          if (i) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        ink(ctx, (9 + Math.sin(t * 0.8 + ph) * 3) * s, color);
      }
    }
    if (era === 4) {
      // Two white butterflies out in the garden, and the fountain's drops.
      for (let i = 0; i < 2; i++) {
        const x = r.x + r.w * (0.3 + i * 0.4) + Math.sin(t * 0.7 + i * 3) * r.w * 0.18;
        const y = r.y + r.h * 0.62 + Math.sin(t * 1.3 + i * 2) * r.h * 0.09;
        const flap = 0.3 + 0.7 * Math.abs(Math.sin(t * 12 + i));
        for (const d of [-1, 1]) {
          oval(ctx, x + d * 2.6 * s * flap, y, 2.8 * s * flap, 3.4 * s, d * 0.5);
          ctx.fillStyle = i ? '#fff3a6' : '#ffffff';
          ctx.fill();
        }
      }
      const cx = r.x + r.w / 2;
      const cy = r.y + r.h * 0.78 - 17 * s;
      ctx.fillStyle = '#eafcff';
      for (let i = 0; i < 8; i++) {
        const k = frac(t * 0.9 + i / 8);
        const d = i % 2 ? 1 : -1;
        circle(ctx, cx + d * k * 13 * s, cy - Math.sin(k * Math.PI) * 10 * s + k * k * 15 * s, 1.4 * s);
        ctx.fill();
      }
    }
  }

  // ------------------------------------------------------------ in the room

  private drawFlames(ctx: Ctx, t: number, A: number): void {
    flames(this.g, this.era).forEach(([x, y, k], i) => {
      const f = 1 + Math.sin(t * 11 + i * 2) * 0.09 + Math.sin(t * 6.3 + i) * 0.08;
      ctx.globalAlpha = A * (0.5 + 0.12 * f);
      put(ctx, this.halo, x, y - 4 * k, k * 0.95 * f);
      ctx.globalAlpha = A;
      ctx.save();
      ctx.translate(x, y + 1);
      ctx.rotate(Math.sin(t * 3.4 + i * 1.7) * 0.07);
      ctx.scale(k * 0.68, k * 0.68 * f);
      put(ctx, this.flame, 0, 0);
      ctx.restore();
    });
  }

  /** A sparrow that hops along the window sill and pecks. */
  private sparrow(ctx: Ctx, t: number): void {
    const { win, s } = this.g;
    const cycle = frac(t / 9);
    const hop = Math.floor(t / 9) % 2;
    const move = clamp((cycle - 0.55) / 0.2, 0, 1);
    const at = hop ? 1 - move : move;
    const x = win.x + win.w * (0.16 + 0.34 * at);
    const lift = move > 0 && move < 1 ? Math.abs(Math.sin(move * Math.PI * 3)) * 7 * s : 0;
    const peck = cycle < 0.3 && frac(t * 1.6) < 0.22 ? 0.55 : 0;
    const face = move > 0 ? (hop ? -1 : 1) : frac(t / 4.3) < 0.5 ? 1 : -1;
    ctx.save();
    ctx.translate(x, win.y + win.h + 2 * s - lift);
    ctx.scale(s * face, s);
    for (const d of [-2, 2]) {
      ctx.beginPath();
      ctx.moveTo(d, -4);
      ctx.lineTo(d + 1, 0);
      ink(ctx, 1.4);
    }
    ctx.beginPath();
    ctx.moveTo(-7, -9);
    ctx.lineTo(-15, -14);
    ctx.lineTo(-13, -8);
    ctx.closePath();
    paint(ctx, '#6d4a34', 1.6);
    oval(ctx, -1, -9, 9, 7, -0.15);
    paint(ctx, '#a9754c', 2);
    oval(ctx, 1, -7, 5.5, 4);
    ctx.fillStyle = '#f0d8b4';
    ctx.fill();
    ctx.translate(4, -13);
    ctx.rotate(peck);
    circle(ctx, 2, -1, 5.6);
    paint(ctx, '#8a5a3a', 1.8);
    ctx.beginPath();
    ctx.moveTo(6.5, -2.5);
    ctx.lineTo(11.5, -0.5);
    ctx.lineTo(6.5, 1.5);
    ctx.closePath();
    paint(ctx, '#f5b43c', 1.2);
    circle(ctx, 3.6, -2.4, 1.3);
    ctx.fillStyle = '#1E1B2E';
    ctx.fill();
    oval(ctx, -5, 5, 5.5, 3.2, 0.3 + Math.sin(t * 2) * 0.05);
    paint(ctx, '#6d4a34', 1.4);
    ctx.restore();
  }

  /** A moth that cannot leave the bulb alone. */
  private moth(ctx: Ctx, t: number, excited: number): void {
    const { lamp, s } = this.g;
    const a = t * (1.5 + excited * 2);
    const rad = (26 + Math.sin(t * 0.9) * 8 + excited * 30) * s;
    const x = lamp.x + Math.cos(a) * rad;
    const y = lamp.y + 4 * s + Math.sin(a * 1.7) * rad * 0.55;
    const flap = 0.25 + 0.75 * Math.abs(Math.sin(t * 23));
    for (const d of [-1, 1]) {
      oval(ctx, x + d * 3.4 * s * flap, y - s, 3.8 * s * flap, 2.8 * s, d * -0.5);
      paint(ctx, '#f4e6c8', 1);
    }
    oval(ctx, x, y, 1.4 * s, 3 * s);
    ctx.fillStyle = '#4a3526';
    ctx.fill();
  }

  private clock(ctx: Ctx, t: number): void {
    const c = clockCentre(this.g);
    const k = c.k;
    const hand = (a: number, len: number, w: number, color: string): void => {
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x + Math.sin(a) * len * k, c.y - Math.cos(a) * len * k);
      ink(ctx, w * k, color);
    };
    hand(t * 0.02 + 5.2, 5, 2, '#3a2010');
    hand(t * 0.21 + 1.2, 7.6, 1.5, '#3a2010');
    hand((Math.floor(t) / 60) * Math.PI * 2, 8.4, 0.9, '#c23a2e');
    circle(ctx, c.x, c.y, 1.5 * k);
    ctx.fillStyle = '#3a2010';
    ctx.fill();
  }

  /** Things in front of the wall: flames, creatures, vines, floating crystals. */
  room(ctx: Ctx, t: number, A: number, excited: number): void {
    const g = this.g;
    const s = g.s;
    const era = this.era;
    this.drawFlames(ctx, t, A);
    if (era === 1) this.sparrow(ctx, t);
    if (era === 2) this.clock(ctx, t);
    if (era === 3) {
      // Glints on the dome and the jewels.
      const [a, , c] = slots(g);
      const k = itemScale(g);
      [[a + 7 * k, g.shelf.y - 30 * k], [c - 6 * k, g.shelf.y - 21 * k], [c + 8 * k, g.shelf.y - 20 * k]].forEach(([x, y], i) => {
        const p = Math.max(0, Math.sin(t * 1.7 + i * 2.2));
        sparkle(ctx, x!, y!, p * p * p * 7 * s, '#ffffff');
      });
    }
    if (this.crystals.length) {
      const k = itemScale(g);
      slots(g).forEach((x, i) => {
        const bob = Math.sin(t * 1.5 + i * 2.1) * 3.4 * k;
        const y = g.shelf.y - 15 * k + bob;
        ctx.globalAlpha = A * (0.55 + 0.2 * Math.sin(t * 2 + i));
        put(ctx, this.halo, x, y - 14 * k, k * 1.2);
        ctx.globalAlpha = A;
        put(ctx, this.crystals[i]!, x, y, k);
        const p = Math.max(0, Math.sin(t * 2.3 + i * 1.9));
        sparkle(ctx, x + 9 * k, y - 26 * k, p * p * 5 * k, '#ffffff');
      });
      for (let i = 0; i < 7; i++) {
        const cyc = frac(t * 0.55 + i * 0.37);
        const rand = rng(50 + i + Math.floor(t * 0.55 + i * 0.37) * 13);
        const near = i < 4;
        const x = near ? g.lamp.x + (rand() - 0.5) * 90 * s : rand() * g.W;
        const y = near ? g.lamp.y + (rand() - 0.4) * 60 * s : g.top + rand() * (g.backY - g.top);
        sparkle(ctx, x, y, Math.sin(cyc * Math.PI) * 5.5 * s, '#ffffff');
      }
    }
    if (this.strands.length) {
      const anchors = [20 * s, 44 * s, g.W - 24 * s];
      this.strands.forEach((strand, i) => {
        ctx.save();
        ctx.translate(anchors[i]!, g.top + 4 * s);
        ctx.rotate(Math.sin(t * (0.75 + i * 0.13) + i * 1.9) * 0.05);
        put(ctx, strand, 0, 0);
        ctx.restore();
      });
      for (let i = 0; i < 5; i++) {
        const k = frac(t * (0.035 + i * 0.004) + i * 0.23);
        const x = g.W * frac(i * 0.37 + 0.08) + Math.sin(t * 1.1 + i * 2) * 20 * s;
        const y = g.top + k * (g.backY - g.top);
        ctx.globalAlpha = A * Math.min(1, Math.min(k, 1 - k) * 8) * 0.9;
        leaf(ctx, x, y, 8 * s, t * 1.4 + i, i % 2 ? '#ffb3c6' : '#fff3e0', 1);
      }
      ctx.globalAlpha = A;
    }
    if (era === 0) this.moth(ctx, t, excited);

    // Dust motes drifting through the light.
    const spanY = g.backY - g.top * 0.5;
    for (const m of this.motes) {
      const fx = frac(m.x + t * 0.006 * m.sp);
      const fy = frac(m.y - t * 0.011 * m.sp);
      const x = fx * g.W + Math.sin(t * 0.6 * m.sp + m.ph) * 14 * s;
      const y = g.top * 0.5 + fy * spanY + Math.cos(t * 0.4 + m.ph) * 8 * s;
      const edge = Math.min(1, Math.min(fy, 1 - fy) * 7);
      ctx.globalAlpha = A * edge * (0.18 + 0.4 * (0.5 + 0.5 * Math.sin(t * 1.7 * m.sp + m.ph * 3)));
      put(ctx, this.dot, x, y, (m.r * 3.4) / 32);
    }
    ctx.globalAlpha = A;
  }
}
