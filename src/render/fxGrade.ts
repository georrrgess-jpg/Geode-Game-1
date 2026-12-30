/**
 * The word on a blow. It pops up in the band of news over the rock and is gone again before the crystal
 * comes, so nothing ever stands in front of the stone. A Good has no word, only a tick at the needle.
 */
import { displayFont, INK } from '../shared/theme';
import type { Stage } from '../shared/layout';
import type { HitGrade } from '../shared/types';
import { clamp, easeOutBack, easeOutCubic, type Ctx } from './fxMath';
import { makeCanvas, remember } from './geodeUtil';
import { Label } from './label';

interface Look {
  text: string;
  /** Height of the letters, CSS px. */
  size: number;
  fill: readonly [string, string, string];
}

type Word = Exclude<HitGrade, 'GOOD'> | 'FINE' | 'GOLD';
const LOOKS: Record<Word, Look> = {
  // every day: a smaller word. The big ones are for the steps of a streak
  FINE: { text: 'Perfect!', size: 21, fill: ['#C8FFD8', '#3FF08C', '#0AA04C'] },
  GOLD: { text: 'Jackpot!', size: 26, fill: ['#FFF7A0', '#FFC62A', '#F2800C'] },
  MISS: { text: 'MISS', size: 24, fill: ['#FFB095', '#FF7A55', '#D23A22'] },
  PERFECT: { text: 'PERFECT', size: 30, fill: ['#C8FFD8', '#3FF08C', '#0AA04C'] },
  JACKPOT: { text: 'JACKPOT', size: 34, fill: ['#FFF7A0', '#FFB62A', '#F2500C'] },
};
const ORDER = ['FINE', 'GOLD', 'PERFECT', 'JACKPOT', 'MISS'] as const;
const OUTLINE = 4.5;
/** It pops in this fast, and is gone this long after the blow. */
const POP = 0.13;
const LIFE = 0.38;
const FADE = 0.1;
/** No word is ever wider than this. */
const WIDEST = 200;

const words = new Map<string, HTMLCanvasElement>();

function wordOf(grade: keyof typeof LOOKS, dpr: number): HTMLCanvasElement {
  const key = `${grade}|${dpr}`;
  const hit = words.get(key);
  if (hit) return hit;
  const { text, size, fill } = LOOKS[grade];
  const pad = OUTLINE + 2;
  const depth = 3;
  const w = Math.ceil(size * text.length * 0.6 + pad * 2);
  const h = Math.ceil(size * 1.02 + pad * 2 + depth);
  const img = makeCanvas(Math.ceil(w * dpr), Math.ceil(h * dpr));
  const c = img.getContext('2d')!;
  c.scale(dpr, dpr);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.font = displayFont(size);
  const x = w / 2;
  const y = (h - depth) / 2;
  const g = c.createLinearGradient(0, y - size * 0.42, 0, y + size * 0.42);
  g.addColorStop(0, fill[0]);
  g.addColorStop(0.42, fill[1]);
  g.addColorStop(1, fill[2]);
  c.strokeStyle = INK;
  c.lineWidth = OUTLINE * 2;
  for (let d = depth; d >= 0; d -= 1.5) c.strokeText(text, x, y + d);
  // a coloured edge under the face gives the letters thickness
  c.fillStyle = fill[2];
  c.fillText(text, x, y + 1.5);
  c.fillStyle = g;
  c.fillText(text, x, y);
  c.beginPath();
  c.rect(0, 0, w, y - size * 0.1);
  c.clip();
  c.fillStyle = 'rgba(255,255,255,0.34)';
  c.fillText(text, x, y);
  return remember(words, key, img, 8);
}

/** Paint everything a blow may say, ahead of time. Safe to be cut short: it goes on where it left off. */
export function warmGrades(dpr: number): void {
  for (const grade of ORDER) wordOf(grade, dpr);
}

const SUB_W = 220;
const SUB_H = 24;

/** The verdict on the last blow, with a short line under the rock when there is more to say. */
export class GradeWord {
  private grade: HitGrade | null = null;
  private word: Word = 'MISS';
  private age = 9;
  private sub = '';
  private subLife = 0;
  private written = '';
  private dpr = 0;
  private needle = 0;
  private readonly label = new Label();
  private readonly box = { text: '', x: 0, y: 0, w: 0, h: 0 };

  /** `needle` is where the hand stood (stage px); the line under the rock is gone after `subLife`, when the sum takes its place. */
  say(grade: HitGrade, sub: string, needle: number, subLife = 0.62, milestone = false): void {
    this.grade = grade;
    if (grade !== 'GOOD') this.word = grade === 'MISS' || milestone ? grade : grade === 'JACKPOT' ? 'GOLD' : 'FINE';
    this.sub = sub;
    this.subLife = subLife;
    this.needle = needle;
    this.age = 0;
  }

  clear(): void {
    this.grade = null;
  }

  /** Where the word stands: it ends at the middle of the rock, so the hammer never lies on it. */
  private place(img: HTMLCanvasElement, stage: Stage, band: { x: number; maxWidth: number }, dpr: number): { x: number; s: number } {
    const right = stage.geode.x + 4;
    const room = Math.max(60, right - (band.x - band.maxWidth / 2));
    const s = Math.min(1, (Math.min(WIDEST, room) * dpr) / img.width);
    return { x: right - (img.width * s) / dpr / 2, s };
  }

  /**
   * The middle of the line under the rock. On a phone on its side the word stands in the same row: the line then
   * begins where the word ends, and stays there when the word has gone.
   */
  private lineAt(stage: Stage, band: { x: number; y: number; maxWidth: number }, row: number, dpr: number): number {
    if (this.grade === null || this.grade === 'GOOD') return stage.geode.x;
    const img = wordOf(this.word, dpr);
    const { x, s } = this.place(img, stage, band, dpr);
    const k = s / dpr;
    if (Math.abs(row - band.y) > (img.height * k + SUB_H) / 2) return stage.geode.x;
    return x + (img.width * k) / 2 + 4 + this.box.w / 2;
  }

  /** The band of news is taken. */
  get up(): boolean {
    return this.grade !== null && this.grade !== 'GOOD' && this.age < LIFE;
  }

  update(dt: number): void {
    this.age += dt;
    if (this.age > Math.max(LIFE, this.subLife)) this.grade = null;
  }

  private writeSub(dpr: number): void {
    this.written = this.sub;
    this.label.paint(SUB_W, SUB_H, dpr, (c) => {
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      let size = 14;
      c.font = displayFont(size);
      let wide = c.measureText(this.sub).width;
      if (wide > SUB_W - 26) {
        c.font = displayFont((size *= (SUB_W - 26) / wide));
        wide = SUB_W - 26;
      }
      c.beginPath();
      c.roundRect(-wide / 2 - 10, -SUB_H / 2 + 1, wide + 20, SUB_H - 2, 11);
      c.fillStyle = 'rgba(36,17,8,0.88)';
      c.fill();
      c.strokeStyle = '#C98A2E';
      c.lineWidth = 1.5;
      c.stroke();
      c.fillStyle = '#FFF2CC';
      c.fillText(this.sub, 0, 0.5);
      this.box.w = wide + 20;
    });
  }

  /** `band` is the middle of the band of news and the most a word may take of it; `row` the middle of the line under the rock, or null while a sum stands there. */
  draw(ctx: Ctx, stage: Stage, band: { x: number; y: number; maxWidth: number }, row: number | null, dpr: number, calm: boolean): void {
    if (this.dpr !== dpr) {
      this.dpr = dpr;
      this.written = '';
      this.label.reserve(SUB_W, SUB_H, dpr); // its canvas is found with the first frame, not inside a blow
    }
    if (!this.grade) return;
    const { age } = this;
    if (this.sub && row !== null && age < this.subLife) {
      if (this.written !== this.sub) this.writeSub(dpr);
      ctx.save();
      ctx.globalAlpha *= clamp(age / 0.08, 0, 1) * clamp((this.subLife - age) / 0.1, 0, 1);
      this.label.draw(ctx, this.lineAt(stage, band, row, dpr), row);
      ctx.restore();
    }
    if (age >= LIFE) return;
    const out = clamp((age - LIFE + FADE) / FADE, 0, 1);
    ctx.save();
    if (this.grade === 'GOOD') this.tick(ctx, stage, age, out, calm);
    else {
      const img = wordOf(this.word, dpr);
      const at = this.place(img, stage, band, dpr);
      const k = clamp(age / POP, 0, 1);
      const good = this.grade !== 'MISS';
      const s = at.s * (calm ? 1 : 0.4 + 0.6 * easeOutBack(k, good ? 3.6 : 2.2));
      const shudder = this.grade === 'MISS' && !calm ? Math.sin(age * 50) * 4 * Math.max(0, 1 - age * 4) : 0;
      ctx.globalAlpha *= clamp(0.3 + age / 0.05, 0, 1) * (1 - out);
      ctx.translate(at.x + shudder, band.y - out * 4);
      // a good word leans into its punch and straightens; for an instant it is white hot
      if (good && !calm) ctx.rotate(-0.09 * (1 - easeOutCubic(clamp(age / 0.18, 0, 1))));
      ctx.scale(s / dpr, s / dpr);
      ctx.drawImage(img, -img.width / 2, -img.height / 2);
      if (good && !calm && age < 0.12) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha *= 0.8 * (1 - age / 0.12);
        ctx.drawImage(img, -img.width / 2, -img.height / 2);
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    ctx.restore();
  }

  /** A small tick over the meter, where the needle stopped. */
  private tick(ctx: Ctx, stage: Stage, age: number, out: number, calm: boolean): void {
    const s = calm ? 1 : easeOutBack(clamp(age / 0.1, 0, 1), 2.4);
    ctx.globalAlpha *= 1 - out;
    ctx.translate(this.needle, stage.bar.y - 9 - (calm ? 0 : 3 * easeOutCubic(clamp(age / 0.2, 0, 1))));
    ctx.scale(s, s);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(-1.5, 4.5);
    ctx.lineTo(6.5, -5);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 7.5;
    ctx.stroke();
    ctx.strokeStyle = '#FFD23C';
    ctx.lineWidth = 3.6;
    ctx.stroke();
  }

  /** What is written on the stage now, for the list of words. */
  list(out: WordBox[], stage: Stage, band: { x: number; y: number; maxWidth: number }, row: number | null): void {
    if (!this.grade) return;
    if (this.sub && row !== null && this.age < this.subLife) out.push({ text: this.sub, x: this.lineAt(stage, band, row, this.dpr || 1) - this.box.w / 2, y: row - SUB_H / 2, w: this.box.w, h: SUB_H });
    if (!this.up || this.grade === 'GOOD') return;
    const dpr = this.dpr || 1;
    const img = wordOf(this.word, dpr);
    const { x, s } = this.place(img, stage, band, dpr);
    const k = s / dpr;
    out.push({ text: LOOKS[this.word].text, x: x - (img.width * k) / 2, y: band.y - (img.height * k) / 2, w: img.width * k, h: img.height * k });
  }
}

/** One text on the canvas and where it stands, in CSS px of the stage canvas. */
export interface WordBox { text: string; x: number; y: number; w: number; h: number }
