/**
 * One era composed for one geometry: a cached painting of the room, plus a light live layer
 * (window scenery, sunbeam, ambient life and the lamp).
 */
import { type Ctx, type Geo, ao, glow, makeCanvas, poly, vGrad } from './bgPaint';
import { Ambient } from './bgAmbient';
import { paintBench } from './bgBench';
import { SHELF } from './bgDecor';
import { paintFrame } from './bgFrame';
import { Lamp, type LampState, flicker } from './bgLamp';
import { type Sprite, put, sprite } from './bgSprite';
import { paintWall } from './bgWalls';
import { glassPath, paintWindowFrame, paintWindowShadow, paintWindowView } from './bgWindow';
import { ERA_PALETTES, type EraPalette } from './palettes';

export type { LampState } from './bgLamp';

export class Scene {
  private base: HTMLCanvasElement;
  /** The glazing and whatever else crosses the glass, re-laid over the moving scenery. */
  private panes: Sprite;
  private beams: Sprite;
  private lamp: Lamp;
  private life: Ambient;
  private pal: EraPalette;

  constructor(readonly geo: Geo, readonly era: number, dpr: number) {
    const g = geo;
    const s = g.s;
    this.pal = ERA_PALETTES[era]!;

    const [base, ctx] = makeCanvas(g.W, g.H, dpr);
    this.base = base;
    paintWall(ctx, g, era);
    paintWindowShadow(ctx, g, era);
    paintWindowView(ctx, g, era);
    paintWindowFrame(ctx, g, era);
    SHELF[era]!(ctx, g);
    this.calmZone(ctx);
    paintBench(ctx, g, era);
    paintFrame(ctx, g, era);
    this.lighting(ctx);

    const r = g.win;
    this.panes = sprite(r.w, r.h, -r.x, -r.y, dpr, (c) => {
      glassPath(c, r, era, -1);
      c.clip();
      paintWindowFrame(c, g, era);
      // Match the edge darkening baked into the room.
      this.vignette(c);
    });
    this.panes.ax = 0;
    this.panes.ay = 0;

    this.beams = this.buildBeams(s);
    this.lamp = new Lamp(g, era, dpr);
    this.life = new Ambient(g, era, dpr);
  }

  /** A soft pool of shade behind the geode, ringed with warm light, so shells and crystals pop. */
  private calmZone(ctx: Ctx): void {
    const g = this.geo;
    const rgb = this.era === 4 ? '18,62,58' : this.pal.shade;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, g.W, g.backY);
    ctx.clip();
    ctx.globalCompositeOperation = 'screen';
    glow(ctx, g.cx, g.gy - g.r * 0.15, g.r * 2.1, this.pal.glow, 0.17);
    ctx.globalCompositeOperation = 'source-over';
    glow(ctx, g.cx, g.gy, g.r * 1.55, rgb, this.era === 4 ? 0.46 : 0.48);
    ctx.restore();
  }

  private vignette(ctx: Ctx): void {
    const g = this.geo;
    const p = this.pal;
    const cx = g.W * 0.48;
    const cy = g.gy - g.r * 0.2;
    const far = Math.hypot(Math.max(cx, g.W - cx), Math.max(cy, g.H - cy));
    const v = ctx.createRadialGradient(cx, cy, g.r * 1.45, cx, cy, far * 1.04);
    v.addColorStop(0, `rgba(${p.shade},0)`);
    v.addColorStop(0.5, `rgba(${p.shade},${p.shadeAlpha * 0.45})`);
    v.addColorStop(1, `rgba(${p.shade},${p.shadeAlpha})`);
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, g.W, g.H);
  }

  /** Lamp pool, corner occlusion and edge darkening, baked into the painting. */
  private lighting(ctx: Ctx): void {
    const g = this.geo;
    const p = this.pal;
    const s = g.s;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    glow(ctx, g.lamp.x - 14 * s, g.lamp.y + 30 * s, (this.era === 0 ? 160 : 130) * s, p.glow, 0.3 * p.glowAlpha);
    ctx.restore();
    this.vignette(ctx);
    // The strips behind the HUD and the dock fall into shadow.
    if (g.top > 0) {
      ctx.fillStyle = vGrad(ctx, 0, g.top + 26 * s, [[0, `rgba(${p.shade},0.55)`], [1, `rgba(${p.shade},0)`]]);
      ctx.fillRect(0, 0, g.W, g.top + 26 * s);
    }
    if (g.H > g.bottom) ao(ctx, 0, g.bottom - 16 * s, g.W, g.H - g.bottom + 16 * s, 'bottom', 0.6);
  }

  /** The key light: soft shafts from the window down to the bench, cached at half resolution. */
  private buildBeams(s: number): Sprite {
    const g = this.geo;
    const p = this.pal;
    const sky = this.era === 4;
    const shafts: Array<[number, number, number]> = sky
      ? [[0.1, 30, 0.42], [0.4, 20, 0.74], [0.68, 24, 1.02]]
      : [[0.2, 18, 0.42], [0.66, 24, 0.74]];
    const y0 = sky ? g.top : g.win.y + g.win.h * 0.22;
    const y1 = g.benchY + 26 * s;
    const left = sky ? 0 : Math.max(0, g.win.x - 30 * s);
    const right = sky ? g.W : Math.min(g.W, g.win.x + g.W * 0.82);
    const sp = sprite(right - left, y1 - y0 + 16 * s, -left, -y0, 0.5, (ctx) => {
      for (const [fx, width, reach] of shafts) {
        const ax = sky ? g.W * fx : g.win.x + g.win.w * fx;
        const bx = sky ? g.W * reach : g.win.x + g.W * reach * 0.9;
        for (const [k, a] of [[1.6, 0.06], [0.95, 0.08], [0.45, 0.09]] as const) {
          const w0 = width * s * k * 0.5;
          const w1 = width * s * k * 1.7;
          poly(ctx, [[ax - w0, y0], [ax + w0, y0 - w0 * 0.4], [bx + w1, y1], [bx - w1, y1 + 8 * s]]);
          const grad = ctx.createLinearGradient(ax, y0, bx, y1);
          grad.addColorStop(0, `rgba(${p.ray},0)`);
          grad.addColorStop(0.16, `rgba(${p.ray},${a * 2.2})`);
          grad.addColorStop(0.65, `rgba(${p.ray},${a})`);
          grad.addColorStop(1, `rgba(${p.ray},0)`);
          ctx.fillStyle = grad;
          ctx.fill();
        }
      }
    });
    sp.ax = -left;
    sp.ay = -y0;
    return sp;
  }

  draw(ctx: Ctx, t: number, lamp: LampState): void {
    const g = this.geo;
    const A = ctx.globalAlpha;
    const tm = lamp.calm ? t * 0.35 : t;
    ctx.drawImage(this.base, 0, 0, g.W, g.H);

    ctx.save();
    glassPath(ctx, g.win, this.era, -1);
    ctx.clip();
    this.life.outside(ctx, tm, A);
    ctx.globalAlpha = A;
    ctx.drawImage(this.panes.c, g.win.x, g.win.y, g.win.w, g.win.h);
    ctx.restore();

    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = A * this.pal.rayAlpha * (0.74 + 0.26 * Math.sin(tm * 0.6))
      * (this.era === 2 ? Math.min(1, flicker(lamp.poked, lamp.calm)) : 1);
    put(ctx, this.beams, Math.sin(tm * 0.27) * 4 * g.s, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = A;

    const excited = lamp.poked === null ? 0 : Math.max(0, 1 - lamp.poked / 2.5);
    this.life.room(ctx, tm, A, excited);
    this.lamp.draw(ctx, tm, lamp, A);
  }
}
