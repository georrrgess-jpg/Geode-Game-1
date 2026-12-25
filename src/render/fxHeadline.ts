/**
 * The one big message on screen. Only one headline ever shows: a newer or more important
 * one replaces it, a delayed one (the reward after the grade) takes its place in turn.
 * It lives in the stage's news band, clear of the rock and the hammer; the verdict on a blow is
 * larger and may hang a little below it.
 * The words are painted once into an offscreen canvas, so a frame is a single blit.
 */
import { bodyFont, displayFont, INK } from '../shared/theme';
import { coinSprite, drawBurstRays, gemSprite } from './fxSprites';
import { clamp, easeOutCubic, sparkle, starPath, type Ctx } from './fxMath';

export type Tone =
  | 'miss' | 'good' | 'perfect' | 'jackpot' | 'coins' | 'gold' | 'rare' | 'epic' | 'mythic' | 'fever';

export interface HeadlineSpec {
  text: string;
  tone: Tone;
  /** Font size of the main line. */
  size: number;
  /** Small second line. */
  sub?: string;
  /** Icon before the main line. */
  coin?: boolean;
  /** Icon before the second line. */
  gemSub?: boolean;
  life?: number;
  delay?: number;
  /** Higher wins. */
  prio: number;
  /** A comic splash behind the word, in this colour: the great blows. */
  splash?: string;
}

interface Waiting {
  spec: HeadlineSpec;
  wait: number;
  overdue: number;
}

const FILL: Record<Tone, readonly string[]> = {
  miss: ['#FF9A78', '#D2492C'],
  good: ['#FFDC5C', '#F5921A'],
  perfect: ['#4DF59C', '#0CA95A'],
  jackpot: ['#FFD23F', '#FF7A12'],
  coins: ['#FFE873', '#FFA516'],
  gold: ['#FFF09A', '#FF9F0E'],
  rare: ['#E4F3FF', '#4FB6FF'],
  epic: ['#F3E2FF', '#B36BFF'],
  mythic: ['#FF8FB0', '#FFD45C', '#7CF0A8', '#6CC4FF', '#C79BFF'],
  fever: ['#FFF3A8', '#FF7A2F'],
};

const SHINY: ReadonlySet<Tone> = new Set<Tone>(['jackpot', 'gold', 'mythic', 'fever', 'epic']);
const MAX_WAITING = 3;
/** A headline is left alone at least this long before a delayed equal takes over. */
const MIN_SHOW = 0.4;
const OVERSHOOT = 1.25;
/** The verdict on a blow takes the band at once, but lets the blow itself be seen before it speaks. */
const isVerdict = (s: HeadlineSpec): boolean => s.tone === 'miss' || s.tone === 'good' || s.splash !== undefined;
const VERDICT_DELAY = 0.12;
/** The words are painted no larger than this: the band they live in is short. */
const MAX_SIZE = 33;
/** A verdict is the loudest word there is. The place plate is away while it shows, so it gets more height. */
const VERDICT_MAX = 48;
const VERDICT_ROOM = 72;
/** Coins with gems under them hang a little too, so the digits keep their size. */
const PAY_ROOM = 60;
/** ...and starts this far below the band's top, clear of the jewel that hangs from the header. */
const VERDICT_TOP = 4;

export class Headline {
  private current: HeadlineSpec | null = null;
  private age = 0;
  private waiting: Waiting[] = [];
  private canvas: HTMLCanvasElement | null = null;
  private painted: HeadlineSpec | null = null;
  private paintedDpr = 0;
  private w = 0;
  private h = 0;
  private originY = 0;
  /** Reduced motion: no slam, no tilt. */
  calm = false;

  /** The text that has the band right now. */
  get text(): string | null {
    return this.current?.text ?? null;
  }

  /** Something is being said, or is about to be. */
  get busy(): boolean {
    return this.current !== null || this.waiting.length > 0;
  }

  clear(): void {
    this.current = null;
    this.waiting = [];
  }

  /** Forget queued messages at or below this priority: the player has moved on. */
  drop(prio: number): void {
    if (this.waiting.length) this.waiting = this.waiting.filter((w) => w.spec.prio > prio);
  }

  show(spec: HeadlineSpec): void {
    const delay = spec.delay ?? 0;
    if (delay <= 0 && (!this.current || spec.prio >= this.current.prio)) {
      this.start(spec);
      return;
    }
    this.waiting.push({ spec, wait: delay, overdue: 0 });
    if (this.waiting.length > MAX_WAITING) this.waiting.shift();
  }

  /** Send the words at or below this priority on their way now: something needs the room. */
  hurry(prio: number): void {
    const c = this.current;
    if (c && c.prio <= prio) this.age = Math.max(this.age, (c.life ?? 1) * 0.82);
  }

  private start(spec: HeadlineSpec): void {
    this.current = spec;
    // already readable while a hit-stop holds the frame
    this.age = spec.delay === undefined && isVerdict(spec) ? -VERDICT_DELAY : 0.03;
  }

  update(dt: number): void {
    if (this.current) {
      this.age += dt;
      if (this.age >= (this.current.life ?? 1)) this.current = null;
    }
    for (let i = 0; i < this.waiting.length; i++) {
      const w = this.waiting[i]!;
      if (w.wait > 0) {
        w.wait -= dt;
        continue;
      }
      const c = this.current;
      if (!c || (w.spec.prio >= c.prio && this.age >= MIN_SHOW)) {
        this.start(w.spec);
        this.waiting.splice(i--, 1);
      } else if ((w.overdue += dt) > 1.2) {
        this.waiting.splice(i--, 1); // stale news is no news
      }
    }
  }

  private paint(spec: HeadlineSpec, dpr: number): void {
    this.painted = spec;
    this.paintedDpr = dpr;
    const c = (this.canvas ??= document.createElement('canvas'));
    let ctx = c.getContext('2d')!;
    const verdict = isVerdict(spec);
    const size = verdict ? Math.min(spec.size * 1.08, VERDICT_MAX) : Math.min(spec.size, MAX_SIZE);
    const subSize = 15;
    ctx.font = displayFont(size);
    const tw = ctx.measureText(spec.text).width;
    const icon = spec.coin ? size * 0.98 : 0;
    ctx.font = bodyFont(subSize, 900);
    const subIcon = spec.gemSub ? subSize * 1.25 : 0;
    const sw = spec.sub ? ctx.measureText(spec.sub).width + subIcon : 0;
    const w = Math.ceil(Math.max(tw + icon, sw) + size * (spec.splash ? 1.5 : 1));
    // money stands on a dark plate: gold on gold light cannot be read
    const plate = !!spec.coin;
    const main = size * 1.22;
    const h = Math.ceil(main + (spec.sub ? subSize * 1.15 : 0) + (plate ? 5 : 0));
    this.w = w;
    this.h = h;
    this.originY = main / 2;
    const s = dpr * OVERSHOOT;
    c.width = Math.ceil(w * s);
    c.height = Math.ceil(h * s);
    ctx = c.getContext('2d')!;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';

    const cy = main / 2;
    const cx = w / 2 + icon / 2;
    if (spec.splash) {
      // a spiky burst behind the word, flattened to its shape
      ctx.save();
      ctx.translate(w / 2, cy);
      ctx.scale(Math.min(w * 0.49, tw * 0.66 + size * 0.5) / size, 0.6);
      ctx.beginPath();
      starPath(ctx, 0, 0, size, size * 0.6, 14, 0.12);
      ctx.restore();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.fillStyle = spec.splash;
      ctx.fill();
      ctx.save();
      ctx.translate(w / 2, cy);
      ctx.scale(Math.min(w * 0.4, tw * 0.56 + size * 0.3) / size, 0.45);
      ctx.beginPath();
      starPath(ctx, 0, 0, size, size * 0.66, 14, 0.34);
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fill();
    }
    if (plate) {
      ctx.beginPath();
      ctx.roundRect(2, 2, w - 4, h - 4, 14);
      ctx.fillStyle = 'rgba(20,10,4,0.76)';
      ctx.fill();
      ctx.strokeStyle = '#D9A441';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.font = displayFont(size);
    if (spec.coin) ctx.drawImage(coinSprite(), cx - tw / 2 - icon, cy - size * 0.46, size * 0.9, size * 0.9);
    // a solid block of depth below, then the ink, a light keyline and the face
    const depth = Math.max(3, size * 0.13);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(5, size * 0.27);
    for (let d = depth; d >= 0; d -= 1.5) ctx.strokeText(spec.text, cx, cy + d);
    ctx.lineWidth = Math.max(2, size * 0.085);
    ctx.strokeStyle = '#FFF9E4';
    ctx.strokeText(spec.text, cx, cy);
    const stops = FILL[spec.tone];
    const g = spec.tone === 'mythic'
      ? ctx.createLinearGradient(cx - tw / 2, 0, cx + tw / 2, 0)
      : ctx.createLinearGradient(0, cy - size * 0.36, 0, cy + size * 0.36);
    stops.forEach((col, i) => g.addColorStop(i / (stops.length - 1), col));
    ctx.fillStyle = g;
    ctx.fillText(spec.text, cx, cy);
    // gloss on the upper half of the letters
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, cy - size * 0.62, w, size * 0.55);
    ctx.clip();
    ctx.fillStyle = `rgba(255,255,255,${verdict || plate ? 0.16 : 0.38})`; // too much of it turns the colour pale
    ctx.fillText(spec.text, cx, cy);
    ctx.restore();

    if (spec.sub) {
      const sy = main + subSize * 0.5;
      const sx = w / 2 + subIcon / 2;
      ctx.font = bodyFont(subSize, 900);
      if (spec.gemSub) {
        ctx.drawImage(gemSprite(), sx - (sw - subIcon) / 2 - subIcon, sy - subSize * 0.62, subSize * 1.15, subSize * 1.15);
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(3.5, subSize * 0.28);
      ctx.strokeText(spec.sub, sx, sy);
      ctx.fillStyle = spec.gemSub ? '#A8FFF0' : '#FFF4DC';
      ctx.fillText(spec.sub, sx, sy);
    }
  }

  /** (x, y) is the centre of the band; the headline never outgrows maxWidth x maxHeight, but a verdict may hang lower. */
  draw(ctx: Ctx, x: number, y: number, maxWidth: number, maxHeight: number, screenWidth: number, dpr: number): void {
    const spec = this.current;
    if (!spec) return;
    // painted while it still holds its tongue, so the frame it appears in stays cheap
    if (this.painted !== spec || this.paintedDpr !== dpr) this.paint(spec, dpr);
    if (this.age < 0) return;
    const life = spec.life ?? 1;
    const k = this.age / life;
    const room = isVerdict(spec) ? VERDICT_ROOM : spec.coin && spec.sub ? PAY_ROOM : 0;
    const hang = maxHeight < room;
    const fit = Math.min(1, maxWidth / (this.w * (spec.splash ? 0.98 : 1.04)), (hang ? room : maxHeight) / this.h);
    const top = hang ? y - maxHeight / 2 + VERDICT_TOP : y - (this.h * fit) / 2;
    // slam: falls in from large, lands flat and wide, springs back
    const t = this.age;
    let pop = 1;
    let wide = 1;
    let tall = 1;
    if (this.calm) pop = 0.85 + 0.15 * easeOutCubic(Math.min(1, t / 0.2));
    else if (t < 0.1) pop = 1 + 0.28 * (1 - t / 0.1) ** 2;
    else {
      const q = t - 0.1;
      const wobble = Math.exp(-q * 13) * Math.cos(q * 30) * 0.12;
      wide = 1 + wobble;
      tall = 1 - wobble * 1.2;
    }
    const s = fit * pop;
    const lean = this.calm || spec.coin || spec.tone === 'miss' ? 0 : -0.045 + Math.sin(t * 7) * 0.012 * Math.max(0, 1 - t);
    const out = clamp((k - 0.78) / 0.22, 0, 1);
    const half = (this.w * fit) / 2;
    const cx = clamp(x, half + 4, Math.max(half + 4, screenWidth - half - 4));
    const shake = spec.tone === 'miss' ? Math.sin(this.age * 46) * 5 * Math.max(0, 1 - this.age * 3) : 0;
    // the block (main line and second line) sits centred in the band, or hangs from its top
    const cy = top + this.originY * fit - easeOutCubic(k) * 2 - out * 6;
    ctx.globalAlpha = Math.min(1, this.age / 0.07 + 0.35) * (1 - out);
    // rays fan out behind the loudest words as they land
    if (SHINY.has(spec.tone) && !this.calm && t < 0.6) {
      const alpha = ctx.globalAlpha;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(this.w * fit * 0.6, this.h * fit * 0.7);
      ctx.rotate(t * 0.9);
      ctx.globalAlpha = alpha * 0.75 * (1 - t / 0.6);
      ctx.globalCompositeOperation = 'lighter';
      drawBurstRays(ctx, FILL[spec.tone][1]!);
      ctx.restore();
    }
    ctx.save();
    ctx.translate(cx + shake, cy);
    ctx.rotate(lean);
    ctx.scale(s * wide, s * tall);
    ctx.drawImage(this.canvas!, -this.w / 2, -this.originY, this.w, this.h);
    ctx.restore();
    if (SHINY.has(spec.tone) && out === 0) {
      const t = this.age;
      for (let i = 0; i < 3; i++) {
        const p = (t * 1.5 + i * 0.34) % 1;
        const sx = cx + ((i * 0.37 + 0.12 + Math.floor(t * 1.5 + i * 0.34) * 0.23) % 1 - 0.5) * this.w * s * 0.85;
        sparkle(ctx, sx, cy - this.originY * fit * 0.4 + i * this.originY * fit * 0.4, 7 * Math.sin(p * Math.PI), '#FFFFFF');
      }
    }
    ctx.globalAlpha = 1;
  }
}
