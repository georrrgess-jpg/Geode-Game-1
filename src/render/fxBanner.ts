/**
 * Milestone ribbons (level up, hammer mastery, stars, skills). They queue and play one at a time
 * low on the stage, so they never cover the find or fight the grade for the headline spot.
 * Each ribbon is painted once offscreen; a frame is one blit and a glint or two.
 */
import { bodyFont, displayFont, INK } from '../shared/theme';
import { clamp, easeOutBack, easeOutCubic, poly, roundRect, sparkle, starPath, withAlpha, type Ctx } from './fxMath';
import { drawBurstRays } from './fxSprites';

export type BannerIcon = 'level' | 'hammer' | 'star' | 'crystal' | 'skill' | 'gem';

export interface BannerSpec {
  title: string;
  sub: string;
  icon: BannerIcon;
  /** Ribbon colour, light then deep. */
  color: string;
  deep: string;
  /** Queued ribbons with the same key replace each other (skills learned in a row). */
  key?: string;
}

const LIFE = 1.9;
const HURRIED = 1.15;
const MAX_QUEUE = 4;
const W = 300;
const H = 66;
const PAD = 14;

function icon(ctx: Ctx, kind: BannerIcon, x: number, y: number, r: number): void {
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  const path = new Path2D();
  if (kind === 'level') {
    // double chevron arrow
    for (const dy of [-7, 7]) {
      path.moveTo(x - r * 0.62, y + dy + 5);
      path.lineTo(x, y + dy - 9);
      path.lineTo(x + r * 0.62, y + dy + 5);
      path.lineTo(x + r * 0.62, y + dy + 12);
      path.lineTo(x, y + dy - 1);
      path.lineTo(x - r * 0.62, y + dy + 12);
      path.closePath();
    }
  } else if (kind === 'hammer') {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.7);
    ctx.fillStyle = '#C98B4A';
    ctx.fillRect(-3.5, -4, 7, r + 8);
    ctx.strokeRect(-3.5, -4, 7, r + 8);
    ctx.fillStyle = '#FFE38A';
    ctx.beginPath();
    poly(ctx, [-r * 0.72, -r * 0.72, r * 0.5, -r * 0.72, r * 0.72, -r * 0.48, r * 0.72, -r * 0.14, r * 0.5, r * 0.08, -r * 0.72, r * 0.08]);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  } else if (kind === 'crystal' || kind === 'gem') {
    path.moveTo(x, y - r * 0.92);
    path.lineTo(x + r * 0.62, y - r * 0.3);
    path.lineTo(x + r * 0.34, y + r * 0.78);
    path.lineTo(x - r * 0.34, y + r * 0.78);
    path.lineTo(x - r * 0.62, y - r * 0.3);
    path.closePath();
  } else if (kind === 'skill') {
    // open book
    path.moveTo(x, y - r * 0.4);
    path.quadraticCurveTo(x - r * 0.45, y - r * 0.8, x - r * 0.86, y - r * 0.5);
    path.lineTo(x - r * 0.86, y + r * 0.6);
    path.quadraticCurveTo(x - r * 0.45, y + r * 0.3, x, y + r * 0.7);
    path.quadraticCurveTo(x + r * 0.45, y + r * 0.3, x + r * 0.86, y + r * 0.6);
    path.lineTo(x + r * 0.86, y - r * 0.5);
    path.quadraticCurveTo(x + r * 0.45, y - r * 0.8, x, y - r * 0.4);
    path.closePath();
    path.moveTo(x, y - r * 0.4);
    path.lineTo(x, y + r * 0.7);
  }
  if (kind === 'star') {
    ctx.beginPath();
    starPath(ctx, x, y + 1, r, r * 0.48, 5, -Math.PI / 2);
    ctx.stroke();
    ctx.fillStyle = '#FFE45C';
    ctx.fill();
  } else {
    ctx.stroke(path);
    ctx.fillStyle = '#FFF6D2';
    ctx.fill(path);
    ctx.stroke(path);
  }
  sparkle(ctx, x - r * 0.32, y - r * 0.34, r * 0.36, '#FFFFFF');
}

function paint(spec: BannerSpec, dpr: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.ceil((W + PAD * 2) * dpr);
  c.height = Math.ceil((H + PAD * 2) * dpr);
  const ctx = c.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, PAD * dpr, PAD * dpr);
  ctx.lineJoin = 'round';

  // swallow tails
  for (const [x, dir] of [[14, -1], [W - 14, 1]] as const) {
    ctx.beginPath();
    poly(ctx, [x, 17, x + dir * 24, 17, x + dir * 13, H / 2 + 7, x + dir * 24, H - 4, x, H - 4]);
    ctx.fillStyle = spec.deep;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  const body = (inset: number, r: number): void => {
    ctx.beginPath();
    roundRect(ctx, 12 + inset, 4 + inset, W - 24 - inset * 2, H - 14 - inset * 2, r);
  };
  body(-4.5, 18);
  ctx.fillStyle = INK;
  ctx.fill();
  body(-2.5, 16);
  const rim = ctx.createLinearGradient(0, 0, 0, H);
  rim.addColorStop(0, '#FFF7C4');
  rim.addColorStop(0.5, '#FFC22E');
  rim.addColorStop(1, '#B56A00');
  ctx.fillStyle = rim;
  ctx.fill();
  body(1.5, 12);
  const g = ctx.createLinearGradient(0, 6, 0, H - 12);
  g.addColorStop(0, spec.color);
  g.addColorStop(1, spec.deep);
  ctx.fillStyle = g;
  ctx.fill();
  body(1.5, 12);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.fillRect(12, 6, W - 24, (H - 14) * 0.4);
  ctx.restore();

  // medallion with the icon
  const mx = 38;
  const my = H / 2 - 3;
  ctx.beginPath();
  ctx.arc(mx, my, 26, 0, Math.PI * 2);
  ctx.fillStyle = rim;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(mx, my, 20, 0, Math.PI * 2);
  ctx.fillStyle = spec.deep;
  ctx.fill();
  icon(ctx, spec.icon, mx, my, 15);

  const tx = (68 + W - 16) / 2;
  const room = W - 90;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let size = 23;
  ctx.font = displayFont(size);
  const tw = ctx.measureText(spec.title).width;
  if (tw > room) ctx.font = displayFont((size *= room / tw));
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.strokeText(spec.title, tx, 23);
  ctx.fillStyle = '#FFF8D8';
  ctx.fillText(spec.title, tx, 23);
  size = 13;
  ctx.font = bodyFont(size, 900);
  const sw = ctx.measureText(spec.sub).width;
  if (sw > room) ctx.font = bodyFont((size * room) / sw, 900);
  ctx.lineWidth = 3;
  ctx.strokeText(spec.sub, tx, 43);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(spec.sub, tx, 43);
  return c;
}

export class Banner {
  private readonly queue: BannerSpec[] = [];
  private current: BannerSpec | null = null;
  private age = 0;
  private canvas: HTMLCanvasElement | null = null;
  private paintedDpr = 0;

  /** The ribbon on screen right now. */
  get text(): string | null {
    return this.current?.title ?? null;
  }

  clear(): void {
    this.queue.length = 0;
    this.current = null;
  }

  /** Take back every ribbon with this key. */
  drop(key: string): void {
    for (let i = this.queue.length - 1; i >= 0; i--) if (this.queue[i]!.key === key) this.queue.splice(i, 1);
    if (this.current?.key === key) this.current = null;
  }

  show(spec: BannerSpec): void {
    if (spec.key) {
      const i = this.queue.findIndex((q) => q.key === spec.key);
      if (i >= 0) {
        this.queue[i] = spec;
        return;
      }
    }
    this.queue.push(spec);
    if (this.queue.length > MAX_QUEUE) this.queue.shift();
  }

  /** `ready` is false while a find is on show: the next ribbon waits its turn. */
  update(dt: number, ready = true): void {
    if (this.current) {
      this.age += dt;
      if (this.age >= (this.queue.length ? HURRIED : LIFE)) this.current = null;
    }
    if (ready && !this.current && this.queue.length) {
      this.current = this.queue.shift()!;
      this.canvas = null;
      this.age = 0;
    }
  }

  /** Centred on (x, y), never wider than maxWidth. */
  draw(ctx: Ctx, x: number, y: number, maxWidth: number, dpr: number, calm: boolean): void {
    const spec = this.current;
    if (!spec) return;
    if (!this.canvas || this.paintedDpr !== dpr) {
      this.paintedDpr = dpr;
      this.canvas = paint(spec, dpr);
    }
    const life = this.queue.length ? HURRIED : LIFE;
    const out = clamp((this.age - (life - 0.25)) / 0.25, 0, 1);
    const inn = clamp(this.age / 0.3, 0, 1);
    const fit = Math.min(1, maxWidth / (W + 20));
    const pop = calm ? 1 : easeOutBack(inn, 2.2);
    ctx.save();
    ctx.translate(x, y + (calm ? 0 : (1 - easeOutCubic(inn)) * 24));
    ctx.globalAlpha = Math.min(1, inn * 2.5) * (1 - out);
    // a fan of light behind it as it lands
    if (!calm && this.age < 0.8) {
      const k = this.age / 0.8;
      ctx.save();
      ctx.globalAlpha *= 0.6 * (1 - k);
      ctx.scale(fit * 190, fit * 70);
      ctx.rotate(this.age * 0.8);
      ctx.globalCompositeOperation = 'lighter';
      drawBurstRays(ctx, spec.color);
      ctx.restore();
    }
    ctx.scale(fit * (0.7 + 0.3 * pop), fit * (2 - pop) * (0.7 + 0.3 * pop));
    ctx.drawImage(this.canvas, -W / 2 - PAD, -H / 2 - PAD, W + PAD * 2, H + PAD * 2);
    // a shine that runs along the ribbon
    const s = (this.age - 0.3) / 0.45;
    if (s > 0 && s < 1) {
      const sx = -W / 2 + 30 + s * (W - 60);
      const g = ctx.createLinearGradient(sx - 26, 0, sx + 26, 0);
      g.addColorStop(0, withAlpha('#FFFFFF', 0));
      g.addColorStop(0.5, withAlpha('#FFFFFF', 0.4));
      g.addColorStop(1, withAlpha('#FFFFFF', 0));
      ctx.fillStyle = g;
      ctx.fillRect(sx - 26, -H / 2 + 7, 52, H - 20);
      sparkle(ctx, sx + 14, -H / 2 + 5, 9 * Math.sin(s * Math.PI), '#FFFFFF');
    }
    ctx.restore();
  }
}
