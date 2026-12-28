/**
 * One era at one place, composed for one geometry: a cached picture built from rendered pieces, plus
 * a light live layer. Out of doors the backdrop of the place stands behind the era's bench; without
 * a place (thumbnails, or when its picture cannot be had) the era's own room does.
 */
import { type Ctx, type Geo, ao, clamp, glow, makeCanvas, poly, vGrad } from './bgPaint';
import { type FarFit, PlaceSign, play } from './bgAlive';
import { Ambient, PlaceLife } from './bgAmbient';
import { FRAMES, art, glassPath, place, roomPieces, shelfSpot } from './bgArt';
import { benchSteps, paintBench } from './bgBench';
import { paintFrame, paintTrimmings } from './bgFrame';
import { Lamp, type LampState, flicker, paintHook } from './bgLamp';
import {
  awningShade, paintPlaceAwning, paintPlaceBack, paintPlaceFallback, paintPlaceFront, placeArtReady, placeFit, placeFrontReady, placeMark,
  placeLook,
} from './bgPlace';
import { type Sprite, put, sprite } from './bgSprite';
import { drawTiles, filledTiles } from './lightSheet';
import { ERA_PALETTES, type EraPalette } from './palettes';

export type { LampState } from './bgLamp';

/** Throw a soft shadow down and right from whatever `draw` puts on the wall. */
function lifted(ctx: Ctx, s: number, draw: () => void): void {
  const m = ctx.getTransform();
  const k = Math.hypot(m.a, m.b);
  ctx.save();
  ctx.shadowColor = 'rgba(22,9,2,0.55)';
  ctx.shadowBlur = 12 * s * k;
  ctx.shadowOffsetX = 5 * s * k;
  ctx.shadowOffsetY = 7 * s * k;
  draw();
  ctx.restore();
}

/** How far the scenery behind the bench may drift to either side, in px on a 390 px phone. */
const PAD = 7;
/** Seconds until it has picked up its drift, and until the life of the place has faded in. */
const SET_OFF = 2.6;
const FADE_IN = 0.7;

/** The part of the stage between header and dock, a little wider than it shows. What lies outside is not painted. */
export const seen = { top: 0, foot: Infinity };

export class Scene {
  private base: HTMLCanvasElement;
  /** Out of doors: the strip above the bench once more, as scenery alone and as what stands before it. */
  private far: HTMLCanvasElement | null = null;
  private near: HTMLCanvasElement | null = null;
  private nearTiles: number[] = [];
  /** Shown at another sharpness than it was painted for: its bands no longer end on whole pixels. */
  stretched = false;
  private sign: PlaceSign | null = null;
  /** When it was first shown at rest. */
  private since = Infinity;
  /** The glazing and whatever else crosses the glass, re-laid over the moving scenery. */
  private panes!: Sprite;
  private beams!: Sprite;
  /** The room with its sunbeams already laid on: a whole-screen blend every frame costs too much. */
  private still: HTMLCanvasElement | null = null;
  private stillStep = NaN;
  private beamAlpha = 0;
  private beamSway = 0;
  private lamp!: Lamp;
  private life: Ambient;
  private drift: PlaceLife | null = null;
  private pal: EraPalette;
  private readonly pieces: string[];
  /** False while some picture was still loading when the room was baked. */
  private complete = false;
  private hasBack = false;
  private hasFront = false;
  /** What is still to be painted before it can be shown. */
  private todo: Array<() => void> = [];

  /**
   * `where` is the place it stands at, or 0 for the era's own room. A `staged` one is painted by
   * calls to build(), a part at a time.
   */
  constructor(readonly geo: Geo, readonly era: number, private readonly dpr: number, readonly where = 0, staged = false) {
    const g = geo;
    this.pal = ERA_PALETTES[era]!;
    this.pieces = where ? ['shelf', 'bench', 'plinth', 'props'].map((n) => `${n}-${era}`).concat('scraps') : roomPieces(era);
    this.base = document.createElement('canvas');
    this.base.width = Math.max(1, Math.round(g.W * dpr));
    this.base.height = Math.max(1, Math.round(g.H * dpr));
    this.life = new Ambient(g, era, dpr);
    if (where) {
      const look = placeLook(where);
      this.todo = [
        ...this.outdoorSteps(),
        () => {
          this.lamp = new Lamp(g, era, placeFit(g).rail);
          this.drift = new PlaceLife(g, look.ambient, look.light, dpr);
        },
        () => {
          this.sign = new PlaceSign(g, this.farFit(), where, dpr);
        },
      ];
      if (!staged) while (!this.build());
      return;
    }
    const r = g.win;
    this.panes = sprite(r.w, r.h, -r.x, -r.y, dpr, () => {});
    this.panes.ax = 0;
    this.panes.ay = 0;
    this.bake();
    this.beams = this.buildBeams(g.s);
    this.lamp = new Lamp(g, era);
  }

  /** Paint the next part. True once there is nothing left to paint. */
  build(): boolean {
    this.todo.shift()?.();
    return this.todo.length === 0;
  }

  private ready(): boolean {
    return this.pieces.every((n) => art(n) !== null);
  }

  /** A picture of the place has arrived since this was painted: time for a new scene. */
  outdated(): boolean {
    if (!this.where) return false;
    return this.hasBack ? !this.hasFront && placeFrontReady(this.where) : placeArtReady(this.where);
  }

  /** The bench at a place: backdrop, shelf on its cords, awning, bench and dressing. */
  private outdoorSteps(): Array<() => void> {
    const g = this.geo;
    const where = this.where;
    // opaque: the browser can copy it without blending
    const ctx = this.base.getContext('2d', { alpha: false })!;
    return [
      () => {
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        this.complete = this.ready();
        this.hasBack = placeArtReady(where) && this.scenery(ctx);
        this.hasFront = placeFrontReady(where);
        if (!this.hasBack) paintPlaceFallback(ctx, g, where);
      },
      () => {
        // a rack behind the rock has nothing to stand on until the ground is there
        if (this.hasBack || !g.shelf.rack) this.shelf(ctx);
        // and is only glimpsed between two rocks: what moves on it is painted once, holding still
        if (this.hasBack && g.shelf.rack) this.life.stillShelf(ctx);
        if (this.hasBack) paintPlaceAwning(ctx, g, where);
        paintHook(ctx, g.lamp.x, placeFit(g).rail, g.s);
      },
      ...benchSteps(ctx, g, this.era, {
        light: placeLook(where).light,
        dressing: () => { if (this.hasBack) paintPlaceFront(ctx, g, where); },
      }),
      () => this.lighting(ctx),
      () => this.splitFar(),
      () => this.splitNear(),
    ];
  }

  // Out of doors the scenery is painted a touch larger, so that it can drift without showing an edge.
  private get pad(): number {
    return PAD * this.geo.s;
  }

  /** Top and foot of the strip that is drawn in two layers, on whole pixels. */
  private get strip(): [y0: number, y1: number] {
    const { top, backY, s } = this.geo;
    return [Math.round(Math.max(0, top - 26) * this.dpr) / this.dpr, Math.round((backY + 9 * s) * this.dpr) / this.dpr];
  }

  private farFit(): FarFit {
    const g = this.geo;
    const f = placeFit(g);
    const zoom = 1 + (this.pad * 2) / g.W;
    return { k: f.k * zoom, x: g.W / 2 + (f.x - g.W / 2) * zoom, y: f.pin + (f.y - f.pin) * zoom };
  }

  private scenery(ctx: Ctx): boolean {
    const g = this.geo;
    const zoom = 1 + (this.pad * 2) / g.W;
    const { pin } = placeFit(g);
    ctx.save();
    ctx.translate(g.W / 2, pin);
    ctx.scale(zoom, zoom);
    ctx.translate(-g.W / 2, -pin);
    const done = paintPlaceBack(ctx, g, this.where);
    ctx.restore();
    return done;
  }

  /** The scenery with every shade that falls on it, so that both layers at rest make the whole picture again. */
  private splitFar(): void {
    this.far = this.near = null;
    if (!this.hasBack) return;
    const g = this.geo;
    const { pad, dpr } = this;
    const [y0, y1] = this.strip;
    const c = document.createElement('canvas');
    c.width = Math.round((g.W + pad * 2) * dpr);
    c.height = Math.round((y1 - y0) * dpr);
    const ctx = c.getContext('2d', { alpha: false });
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, pad * dpr, -y0 * dpr);
    this.scenery(ctx);
    awningShade(ctx, g, pad);
    ao(ctx, -pad, g.backY - 20 * g.s, g.W + pad * 2, 20 * g.s, 'bottom', 0.5);
    this.lighting(ctx, pad);
    this.far = c;
  }

  /** What stands in front of it: painted once more for its outline, then filled from the finished picture. */
  private splitNear(): void {
    if (!this.far) return;
    const g = this.geo;
    const [y0, y1] = this.strip;
    const [c, ctx] = makeCanvas(g.W, y1 - y0, this.dpr);
    ctx.translate(0, -y0);
    this.shelf(ctx);
    if (g.shelf.rack) this.life.stillShelf(ctx);
    paintPlaceAwning(ctx, g, this.where);
    paintHook(ctx, g.lamp.x, placeFit(g).rail, g.s);
    for (const step of benchSteps(ctx, g, this.era, {
      light: placeLook(this.where).light, dressing: () => paintPlaceFront(ctx, g, this.where),
    })) step();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-in';
    ctx.drawImage(this.base, 0, 0, g.W, g.H);
    this.near = c;
    this.nearTiles = filledTiles(c);
  }

  /** Paint the still parts of the room, back to front. */
  private bake(): void {
    const g = this.geo;
    const ctx = this.base.getContext('2d')!;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.complete = this.ready();
    this.stillStep = NaN;
    this.wall(ctx);
    this.window(ctx);
    this.shelf(ctx);
    this.calmZone(ctx);
    paintBench(ctx, g, this.era);
    paintFrame(ctx, g, this.era);
    paintTrimmings(ctx, g, this.era);
    this.lighting(ctx);
    this.glazing();
  }

  /** The back wall, tiled along the bench, and put slightly out of focus behind the rock. */
  private wall(ctx: Ctx): void {
    const g = this.geo;
    ctx.fillStyle = vGrad(ctx, 0, g.backY, [[0, this.pal.wall[1]], [1, this.pal.wall[0]]]);
    ctx.fillRect(0, 0, g.W, g.H);
    const img = art(`wall-${this.era}`);
    if (!img) return;
    const h = Math.ceil(Math.max(g.backY, Math.min(g.W * 0.34, g.backY * 1.35)));
    const w = Math.ceil(h * (img.naturalWidth / img.naturalHeight));
    ctx.imageSmoothingQuality = 'high';
    let x = Math.round(g.cx - w / 2);
    while (x > 0) x -= w;
    for (; x < g.W; x += w) ctx.drawImage(img, x, g.backY - h + 1, w + 0.5, h);

    // Depth of field: a small copy of the wall, stretched back over the middle.
    const reach = g.r * 1.9;
    const [small, sc] = makeCanvas(g.W / 4, g.backY / 4, 1);
    sc.imageSmoothingQuality = 'high';
    sc.drawImage(this.base, 0, 0, g.W * this.dpr, g.backY * this.dpr, 0, 0, small.width, small.height);
    const [soft, fc] = makeCanvas(reach * 2, reach * 2, 1);
    fc.imageSmoothingQuality = 'high';
    fc.drawImage(small, reach - g.cx, reach - g.gy, small.width * 4, small.height * 4);
    fc.globalCompositeOperation = 'destination-in';
    const mask = fc.createRadialGradient(reach, reach, reach * 0.4, reach, reach, reach);
    mask.addColorStop(0, 'rgba(0,0,0,0.92)');
    mask.addColorStop(1, 'rgba(0,0,0,0)');
    fc.fillStyle = mask;
    fc.fillRect(0, 0, reach * 2, reach * 2);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, g.W, g.backY);
    ctx.clip();
    ctx.drawImage(soft, g.cx - reach, g.gy - reach, reach * 2, reach * 2);
    ctx.restore();
  }

  private window(ctx: Ctx): void {
    const g = this.geo;
    const r = g.win;
    ctx.save();
    glassPath(ctx, r, this.era, 1);
    ctx.clip();
    const view = art(`view-${this.era}`);
    if (view) ctx.drawImage(view, r.x - 1, r.y - 1, r.w + 2, r.h + 2);
    // Recess shade from the upper left.
    ao(ctx, r.x, r.y, r.w, 14 * g.s, 'top', 0.4);
    ao(ctx, r.x, r.y, 11 * g.s, r.h, 'left', 0.35);
    ctx.restore();
    lifted(ctx, g.s, () => place(ctx, art(`window-${this.era}`), FRAMES.window, r.x, r.y + r.h, r.w));
  }

  private shelf(ctx: Ctx): void {
    const g = this.geo;
    const s = g.s;
    const { x, y, u } = shelfSpot(g);
    if (!g.shelf.rack && (this.era === 0 || this.where)) {
      // Hung on two ropes off the beam, or on thinner cords off the awning.
      const thin = this.where ? 0.62 : 1;
      for (const rx of [x, x + u]) {
        ctx.beginPath();
        ctx.moveTo(rx, g.top);
        ctx.lineTo(rx, y);
        ctx.lineCap = 'round';
        for (const [w, color] of [[4.6, '#4a2410'], [3, '#b98a48'], [1, '#f2d298']] as const) {
          ctx.lineWidth = w * s * thin;
          ctx.strokeStyle = color;
          ctx.stroke();
        }
      }
    }
    if (this.where) {
      place(ctx, art(`shelf-${this.era}`), FRAMES.shelf, x, y, u);
      return;
    }
    lifted(ctx, s, () => place(ctx, art(`shelf-${this.era}`), FRAMES.shelf, x, y, u));
  }

  /** Indoors: a soft pool of shade behind the geode, ringed with warm light, so shells and crystals pop. */
  private calmZone(ctx: Ctx): void {
    const g = this.geo;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, g.W, g.backY);
    ctx.clip();
    ctx.globalCompositeOperation = 'screen';
    glow(ctx, g.cx, g.gy - g.r * 0.15, g.r * 2.3, this.pal.glow, 0.2);
    ctx.globalCompositeOperation = 'source-over';
    glow(ctx, g.cx, g.gy, g.r * 1.55, this.era === 4 ? '18,62,58' : this.pal.shade, this.era === 4 ? 0.36 : 0.42);
    ctx.restore();
  }

  private vignette(ctx: Ctx, pad = 0): void {
    const g = this.geo;
    const p = this.pal;
    const cx = g.W * 0.48;
    const cy = g.gy - g.r * 0.2;
    const far = Math.hypot(Math.max(cx, g.W - cx), Math.max(cy, g.H - cy));
    const v = ctx.createRadialGradient(cx, cy, g.r * 1.45, cx, cy, far * 1.04);
    // the backdrops bring their own edge darkening
    const alpha = p.shadeAlpha * (this.where ? 0.16 : 1);
    v.addColorStop(0, `rgba(${p.shade},0)`);
    v.addColorStop(0.5, `rgba(${p.shade},${alpha * 0.45})`);
    v.addColorStop(1, `rgba(${p.shade},${alpha})`);
    ctx.fillStyle = v;
    ctx.fillRect(-pad, 0, g.W + pad * 2, g.H);
  }

  /** Lamp pool, corner occlusion and edge darkening, baked into the picture. */
  private lighting(ctx: Ctx, pad = 0): void {
    const g = this.geo;
    const p = this.pal;
    const s = g.s;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    // out of doors it stays at the side: the clearing behind the rock is meant to be deep
    glow(ctx, g.lamp.x - (this.where ? 0 : 14) * s, g.lamp.y + 30 * s, (this.where ? 80 : this.era === 0 ? 160 : 130) * s, p.glow,
      (this.where ? 0.16 : 0.3) * p.glowAlpha);
    ctx.restore();
    this.vignette(ctx, pad);
    // The strips behind the HUD and the dock fall into shadow.
    if (g.top > 0) {
      ctx.fillStyle = vGrad(ctx, 0, g.top + 26 * s, [
        [0, `rgba(${p.shade},${this.where ? 0.3 : 0.55})`], [1, `rgba(${p.shade},0)`],
      ]);
      ctx.fillRect(-pad, 0, g.W + pad * 2, g.top + 26 * s);
    }
    if (g.H > g.bottom) ao(ctx, 0, g.bottom - 16 * s, g.W, g.H - g.bottom + 16 * s, 'bottom', 0.6);
  }

  private glazing(): void {
    const r = this.geo.win;
    const c = this.panes.c.getContext('2d')!;
    c.setTransform(this.dpr, 0, 0, this.dpr, -r.x * this.dpr, -r.y * this.dpr);
    c.save();
    glassPath(c, r, this.era, 1);
    c.clip();
    place(c, art(`window-${this.era}`), FRAMES.window, r.x, r.y + r.h, r.w);
    // Match the edge darkening baked into the room.
    c.globalCompositeOperation = 'source-atop';
    this.vignette(c);
    c.globalCompositeOperation = 'source-over';
    // A sheen across the glass.
    c.strokeStyle = 'rgba(255,255,255,0.14)';
    c.lineCap = 'round';
    for (const [dx, len, lw] of [[0.16, 0.3, 7], [0.3, 0.17, 3]] as const) {
      c.lineWidth = lw * this.geo.s;
      c.beginPath();
      c.moveTo(r.x + r.w * dx, r.y + r.h * 0.78);
      c.lineTo(r.x + r.w * (dx + len), r.y + r.h * 0.78 - r.w * len * 1.5);
      c.stroke();
    }
    c.restore();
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

  /**
   * The beams drift so slowly that a few updates a second look the same as sixty. The lamp's
   * flicker, which they follow in one era, gets every frame.
   */
  private refreshStill(t: number, lamp: LampState, tm: number): void {
    const g = this.geo;
    const flickering = this.era === 2 && lamp.poked !== null && lamp.poked < 4;
    const step = Math.floor(t * (flickering ? 60 : 12));
    if (this.still && step === this.stillStep) return;
    this.stillStep = step;
    this.beamAlpha = this.pal.rayAlpha * (0.74 + 0.26 * Math.sin(tm * 0.6))
      * (this.era === 2 ? Math.min(1, flicker(lamp.poked, lamp.calm)) : 1);
    this.beamSway = Math.sin(tm * 0.27) * 4 * g.s;
    if (!this.still) {
      this.still = document.createElement('canvas');
      this.still.width = this.base.width;
      this.still.height = this.base.height;
    }
    // opaque: the browser can copy it without blending
    const c = this.still.getContext('2d', { alpha: false })!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.base, 0, 0);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.sunbeams(c, 1);
  }

  private sunbeams(ctx: Ctx, A: number): void {
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = A * this.beamAlpha;
    put(ctx, this.beams, this.beamSway, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = A;
  }

  /** The still picture alone, for laying one scene over another. */
  get picture(): HTMLCanvasElement {
    return this.still ?? this.base;
  }

  /** Repaint once the last piece of the bench has loaded. */
  refresh(): void {
    if (this.complete || !this.ready()) return;
    if (this.where) for (const step of this.outdoorSteps()) step();
    else this.bake();
  }

  /**
   * Out of doors, at rest: the scenery drifts a few px behind the bench, leans away from the needle and
   * gives under a blow, with the life of the place between the two. A struggling device gets the one picture.
   */
  show(ctx: Ctx, t: number, lamp: LampState, lean: boolean): void {
    const g = this.geo;
    this.refresh();
    if (!this.far || !this.near || !this.sign || lean) {
      ctx.drawImage(this.base, 0, 0, g.W, g.H);
      return;
    }
    if (t < this.since) this.since = t;
    const { pad, dpr } = this;
    const A = ctx.globalAlpha;
    const [y0, y1] = this.strip;
    let dx = 0;
    let dy = 0;
    if (!lamp.calm) {
      const k = clamp((t - this.since) / SET_OFF, 0, 1);
      const roam = k * k * (3 - 2 * k) * g.s;
      dx = clamp((Math.sin(t * 0.23) * 3.4 + Math.sin(t * 0.09 + 1) * 1.2) * roam - play.needle * 1.7 * g.s + play.shove, -pad, pad);
      dy = clamp(Math.sin(t * 0.17 + 2) * 1.1 * roam + Math.abs(play.shove) * 0.22, -2, 2);
    }
    if (this.stretched) ctx.drawImage(this.base, 0, 0, g.W, g.H);
    ctx.drawImage(this.far, -pad + dx, y0 + dy, g.W + pad * 2, y1 - y0);
    const tm = lamp.calm ? 21.4 : t + play.blown;
    const shows = A * clamp((t - this.since) / FADE_IN, 0, 1);
    this.sign.draw(ctx, tm, shows, dx, dy);
    ctx.globalAlpha = A;
    // (most of it is empty)
    drawTiles(ctx, this.near, this.nearTiles, 0, y0, 1 / dpr);
    // the header and the bench hide the rest of the scenery: those parts come from the whole picture
    const { width: w, height: h } = this.base;
    const top = Math.max(0, Math.floor(seen.top * dpr));
    const foot = Math.min(h, Math.ceil(seen.foot * dpr));
    const [s0, s1] = [Math.round(y0 * dpr), Math.round(y1 * dpr)];
    if (s0 > top) ctx.drawImage(this.base, 0, top, w, s0 - top, 0, top / dpr, g.W, (s0 - top) / dpr);
    if (foot > s1) ctx.drawImage(this.base, 0, s1, w, foot - s1, 0, s1 / dpr, g.W, (foot - s1) / dpr);
  }

  /** Out of doors: what moves over the still picture. `mix` fades the place's own life in on arrival. */
  live(ctx: Ctx, t: number, lamp: LampState, mix: number, lean: boolean): void {
    const A = ctx.globalAlpha;
    const tm = lamp.calm ? t * 0.35 : t;
    const excited = lamp.poked === null ? 0 : Math.max(0, 1 - lamp.poked / 2.5);
    if (mix > 0) this.drift!.draw(ctx, lamp.calm ? null : t + play.blown, A * mix, lean);
    ctx.globalAlpha = A;
    this.life.outdoors(ctx, tm, A, excited);
    this.lamp.draw(ctx, tm, lamp, A);
  }

  /** Where the landmark of the place is on screen, and how far round it a tap counts and its light reaches. */
  landmark(): { x: number; y: number; r: number } {
    return placeMark(this.farFit(), this.where);
  }

  /** The landmark's reaction, `age` seconds after the tap, or its greeting to somebody who arrives. */
  answer(ctx: Ctx, age: number, calm: boolean, greet: boolean): void {
    const { x, y, r } = this.landmark();
    this.drift?.answer(ctx, x, y, r, age, ctx.globalAlpha, calm, greet);
  }

  draw(ctx: Ctx, t: number, lamp: LampState): void {
    if (this.where) {
      this.refresh();
      ctx.drawImage(this.base, 0, 0, this.geo.W, this.geo.H);
      this.live(ctx, t, lamp, 1, false);
      return;
    }
    const g = this.geo;
    const A = ctx.globalAlpha;
    const tm = lamp.calm ? t * 0.35 : t;
    this.refresh();
    this.refreshStill(t, lamp, tm);
    ctx.drawImage(this.still!, 0, 0, g.W, g.H);

    // The window moves, so it is rebuilt over the still: view, scenery, glazing, then its light.
    ctx.save();
    glassPath(ctx, g.win, this.era, -1);
    ctx.clip();
    ctx.drawImage(this.base, 0, 0, g.W, g.H);
    this.life.outside(ctx, tm, A);
    ctx.globalAlpha = A;
    ctx.drawImage(this.panes.c, g.win.x, g.win.y, g.win.w, g.win.h);
    this.sunbeams(ctx, A);
    ctx.restore();

    const excited = lamp.poked === null ? 0 : Math.max(0, 1 - lamp.poked / 2.5);
    this.life.room(ctx, tm, A, excited);
    this.lamp.draw(ctx, tm, lamp, A);
  }
}
