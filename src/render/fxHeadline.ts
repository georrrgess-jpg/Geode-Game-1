/**
 * The one big message on screen. Only one headline ever shows: a newer or more important
 * one replaces it, a delayed one (the reward after the grade) takes its place in turn.
 * The words are painted once into an offscreen canvas, so a frame is a single blit.
 */
import { bodyFont, displayFont, INK } from '../shared/theme';
import { coinSprite, gemSprite } from './fxSprites';
import { clamp, easeOutBack, easeOutCubic, sparkle, type Ctx } from './fxMath';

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
}

interface Waiting {
  spec: HeadlineSpec;
  wait: number;
  overdue: number;
}

const FILL: Record<Tone, readonly string[]> = {
  miss: ['#EDEAF8', '#9E96BE'],
  good: ['#FFEBB8', '#F2A428'],
  perfect: ['#D4FFE8', '#27CE7C'],
  jackpot: ['#FFFDF0', '#FFC82E'],
  coins: ['#FFF6C4', '#FFC22E'],
  gold: ['#FFFBE0', '#FFB71C'],
  rare: ['#E4F3FF', '#4FB6FF'],
  epic: ['#F3E2FF', '#B36BFF'],
  mythic: ['#FF8FB0', '#FFD45C', '#7CF0A8', '#6CC4FF', '#C79BFF'],
  fever: ['#FFF3A8', '#FF7A2F'],
};

const SHINY: ReadonlySet<Tone> = new Set<Tone>(['jackpot', 'gold', 'mythic', 'fever', 'epic']);
const MAX_WAITING = 3;
/** A headline is left alone at least this long before a delayed equal takes over. */
const MIN_SHOW = 0.4;
const OVERSHOOT = 1.15;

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

  /** The text on screen right now, for tests. */
  get text(): string | null {
    return this.current?.text ?? null;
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

  private start(spec: HeadlineSpec): void {
    this.current = spec;
    this.age = 0.05; // already readable while a hit-stop holds the frame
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
    const size = spec.size;
    const subSize = Math.max(13, size * 0.44);
    ctx.font = displayFont(size);
    const tw = ctx.measureText(spec.text).width;
    const icon = spec.coin ? size * 0.98 : 0;
    ctx.font = bodyFont(subSize, 900);
    const subIcon = spec.gemSub ? subSize * 1.25 : 0;
    const sw = spec.sub ? ctx.measureText(spec.sub).width + subIcon : 0;
    const w = Math.ceil(Math.max(tw + icon, sw) + size * 0.8);
    const main = size * 1.45;
    const h = Math.ceil(main + (spec.sub ? subSize * 1.6 : 0));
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
    ctx.font = displayFont(size);
    if (spec.coin) ctx.drawImage(coinSprite(), cx - tw / 2 - icon, cy - size * 0.46, size * 0.9, size * 0.9);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(4, size * 0.2);
    ctx.strokeText(spec.text, cx, cy + size * 0.1);
    ctx.strokeText(spec.text, cx, cy);
    const stops = FILL[spec.tone];
    const g = spec.tone === 'mythic'
      ? ctx.createLinearGradient(cx - tw / 2, 0, cx + tw / 2, 0)
      : ctx.createLinearGradient(0, cy - size * 0.36, 0, cy + size * 0.36);
    stops.forEach((col, i) => g.addColorStop(i / (stops.length - 1), col));
    ctx.fillStyle = g;
    ctx.fillText(spec.text, cx, cy);

    if (spec.sub) {
      const sy = main + subSize * 0.45;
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

  /** (x, y) is the centre of the main line; the headline never gets wider than maxWidth. */
  draw(ctx: Ctx, x: number, y: number, maxWidth: number, screenWidth: number, dpr: number): void {
    const spec = this.current;
    if (!spec) return;
    if (this.painted !== spec || this.paintedDpr !== dpr) this.paint(spec, dpr);
    const life = spec.life ?? 1;
    const k = this.age / life;
    const fit = Math.min(1, maxWidth / (this.w * 1.04));
    const pop = 0.6 + 0.4 * easeOutBack(Math.min(1, this.age / 0.22), 2.2);
    const s = fit * pop;
    const out = clamp((k - 0.78) / 0.22, 0, 1);
    const half = (this.w * fit) / 2;
    const cx = clamp(x, half + 4, Math.max(half + 4, screenWidth - half - 4));
    const shake = spec.tone === 'miss' ? Math.sin(this.age * 46) * 5 * Math.max(0, 1 - this.age * 3) : 0;
    const cy = y - easeOutCubic(k) * 8 - out * 10;
    ctx.globalAlpha = Math.min(1, this.age / 0.07 + 0.25) * (1 - out);
    ctx.drawImage(this.canvas!, cx + shake - (this.w / 2) * s, cy - this.originY * s, this.w * s, this.h * s);
    if (SHINY.has(spec.tone) && out === 0) {
      const t = this.age;
      for (let i = 0; i < 3; i++) {
        const p = (t * 1.5 + i * 0.34) % 1;
        const sx = cx + ((i * 0.37 + 0.12 + Math.floor(t * 1.5 + i * 0.34) * 0.23) % 1 - 0.5) * this.w * s * 0.85;
        sparkle(ctx, sx, cy - spec.size * 0.3 + i * spec.size * 0.28, 8 * Math.sin(p * Math.PI), '#FFFFFF');
      }
    }
    ctx.globalAlpha = 1;
  }
}
