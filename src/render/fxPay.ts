/**
 * The payout, counted up in a row of its own above the find's plate while its coins leave the crystal. The
 * figures come from a strip of digits painted once, so counting costs a handful of small copies.
 */
import { displayFont, formatNum, INK } from '../shared/theme';
import { coinSprite, gemSprite } from './fxSprites';
import { clamp, easeInOut, easeOutBack, easeOutCubic, type Ctx } from './fxMath';
import { makeCanvas } from './geodeUtil';

const GLYPHS = '0123456789,.+xKMBTQai';
const GOLD: readonly [string, string] = ['#FFF08A', '#FFB01C'];
const TEAL: readonly [string, string] = ['#D8FFF6', '#4FEBD0'];

interface Strip {
  canvas: HTMLCanvasElement;
  size: number;
  dpr: number;
  cell: number;
  high: number;
  widths: number[];
}

let strip: Strip | null = null;

function digits(size: number, dpr: number): Strip {
  if (strip && strip.size === size && strip.dpr === dpr) return strip;
  const cell = Math.ceil(size * 1.15);
  const high = Math.ceil(size * 1.4);
  const canvas = makeCanvas(Math.ceil(cell * GLYPHS.length * dpr), Math.ceil(high * 2 * dpr));
  const c = canvas.getContext('2d')!;
  c.scale(dpr, dpr);
  c.font = displayFont(size);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  const widths = [...GLYPHS].map((ch) => c.measureText(ch).width);
  for (const [row, fill] of [GOLD, TEAL].entries()) {
    const y = high * (row + 0.5);
    const g = c.createLinearGradient(0, y - size * 0.4, 0, y + size * 0.4);
    g.addColorStop(0, fill[0]);
    g.addColorStop(1, fill[1]);
    [...GLYPHS].forEach((ch, i) => {
      c.strokeStyle = INK;
      c.lineWidth = size * 0.17;
      c.strokeText(ch, cell * (i + 0.5), y + 1.5);
      c.strokeText(ch, cell * (i + 0.5), y);
      c.fillStyle = g;
      c.fillText(ch, cell * (i + 0.5), y);
    });
  }
  return (strip = { canvas, size, dpr, cell, high, widths });
}

/** How tall the pill is, for a digit's height. */
const TALL = 1.42;
export const payHeight = (r: number): number => paySize(r) * TALL;

/** The digits come in one size for the stage. */
export const paySize = (r: number): number => Math.round(clamp(r * 0.3, 20, 34));
export const warmPay = (r: number, dpr: number): void => void digits(paySize(r), dpr);

export interface Payout {
  coins: number;
  gems: number;
  /** A twin rock's two shares, which meet in the total. */
  shares?: readonly [number, number];
  delay: number;
  life: number;
  /** Paid as the next rock comes down (a held find was sold): it is not hurried off. */
  keep?: boolean;
}

const COUNT_UP = 0.35;
const JOIN = 0.34;

export class PayWord {
  private pay: Payout | null = null;
  private age = 0;
  private wide = 0;

  show(pay: Payout): void {
    this.pay = pay;
    this.age = -pay.delay;
  }

  clear(): void {
    this.pay = null;
  }

  /** The next rock is coming down: make room. */
  hurry(): void {
    if (!this.pay || this.pay.keep) return;
    if (this.age < 0) this.pay = null;
    else this.age = Math.max(this.age, this.pay.life - 0.14);
  }

  update(dt: number): void {
    if (!this.pay) return;
    this.age += dt;
    if (this.age >= this.pay.life) this.pay = null;
  }

  private line(ctx: Ctx, s: Strip, text: string, x: number, y: number, k: number, row: 0 | 1): number {
    const sq = s.dpr;
    for (let i = 0; i < text.length; i++) {
      const g = GLYPHS.indexOf(text[i]!);
      if (g < 0) continue;
      const w = s.widths[g]! * k;
      ctx.drawImage(
        s.canvas, g * s.cell * sq, row * s.high * sq, s.cell * sq, s.high * sq,
        x + w / 2 - (s.cell * k) / 2, y - (s.high * k) / 2, s.cell * k, s.high * k,
      );
      x += w;
    }
    return x;
  }

  private width(s: Strip, text: string, k: number): number {
    let w = 0;
    for (let i = 0; i < text.length; i++) w += (s.widths[GLYPHS.indexOf(text[i]!)] ?? 0) * k;
    return w;
  }

  private plate(
    ctx: Ctx, s: Strip, x: number, bottom: number, coins: number, gems: number, k: number, room: number, glint = -1,
  ): void {
    const size = s.size;
    const money = coins > 0 ? `+${formatNum(coins)}` : '';
    const stones = gems > 0 ? `+${formatNum(gems)}` : '';
    const small = money ? 0.72 : 1;
    const wm = money ? size * 1.08 + this.width(s, money, 1) : 0;
    const wg = stones ? size * small * 1.05 + this.width(s, stones, small) : 0;
    const gap = money && stones ? size * 0.4 : 0;
    const w = wm + gap + wg + size * 0.95;
    const h = size * TALL;
    ctx.save();
    const fit = k * Math.min(1, room / w);
    // it grows from its lower edge, which never moves
    ctx.translate(x, bottom - (h * fit) / 2);
    this.wide = w * Math.min(1, room / w);
    ctx.scale(fit, fit);
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, h / 2);
    ctx.fillStyle = 'rgba(24,11,5,0.88)';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#E0AC48';
    ctx.stroke();
    let at = -w / 2 + size * 0.42;
    if (money) {
      ctx.drawImage(coinSprite(), at, -size * 0.5, size, size);
      at = this.line(ctx, s, money, at + size * 1.08, 0, 1, 0) + gap;
    }
    if (stones) {
      const g = size * small;
      ctx.drawImage(gemSprite(), at, -g * 0.5, g, g);
      this.line(ctx, s, stones, at + g * 1.05, 0, small, 1);
    }
    if (glint > 0 && glint < 1) {
      // a slanted light inside the rim, brightest halfway
      const gx = -w / 2 + h * 0.4 + (w - h * 0.8) * glint;
      const lean = h * 0.18;
      const wide = size * 0.3 * Math.sin(Math.PI * glint);
      ctx.globalAlpha *= 0.55 * Math.sin(Math.PI * glint);
      ctx.fillStyle = '#FFF8D8';
      ctx.beginPath();
      ctx.moveTo(gx + lean - wide, -h * 0.44);
      ctx.lineTo(gx + lean + wide, -h * 0.44);
      ctx.lineTo(gx - lean + wide, h * 0.44);
      ctx.lineTo(gx - lean - wide, h * 0.44);
      ctx.fill();
    }
    ctx.restore();
  }

  /** A sum has the row now. */
  get up(): boolean {
    return this.pay !== null && this.age >= 0;
  }

  /** The room the sum takes now, or null. */
  box(x: number, bottom: number, r: number): { text: string; x: number; y: number; w: number; h: number } | null {
    const p = this.pay;
    if (!p || this.age <= 0) return null;
    const h = payHeight(r);
    return { text: p.coins ? `+${formatNum(p.coins)}` : `+${formatNum(p.gems)}`, x: x - this.wide / 2, y: bottom - h, w: this.wide, h };
  }

  /** `bottom` is the pill's lower edge. */
  draw(ctx: Ctx, x: number, bottom: number, r: number, room: number, dpr: number, calm: boolean): void {
    const p = this.pay;
    if (!p || this.age < 0) return;
    const s = digits(paySize(r), dpr);
    const base = ctx.globalAlpha;
    ctx.globalAlpha = base * clamp(this.age / 0.06 + 0.3, 0, 1) * clamp((p.life - this.age) / 0.14, 0, 1);
    const pop = calm ? 1 : easeOutBack(clamp(this.age / 0.2, 0, 1), 2.2) * 0.4 + 0.6;
    if (p.shares && this.age < JOIN) {
      const near = easeInOut(clamp((this.age - 0.16) / (JOIN - 0.16), 0, 1));
      p.shares.forEach((share, i) => {
        this.plate(ctx, s, x + (i ? 1 : -1) * r * 0.72 * (1 - near), bottom, share, 0, pop * 0.82, room * 0.6);
      });
    } else {
      const t = this.age - (p.shares ? JOIN : 0);
      const up = p.shares ? 1 : easeOutCubic(clamp(t / COUNT_UP, 0, 1));
      // a last kick when the count is full
      const land = t - (p.shares ? 0 : COUNT_UP);
      const kick = calm || land < 0 ? 0 : 0.08 * Math.exp(-land * 14) * Math.cos(land * 26);
      this.plate(ctx, s, x, bottom, p.coins * up, Math.ceil(p.gems * up), (p.shares ? 1 : pop) * (1 + kick), room, calm ? -1 : land / 0.3);
    }
    ctx.globalAlpha = base;
  }
}
