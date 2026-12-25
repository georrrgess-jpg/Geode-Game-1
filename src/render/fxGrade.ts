/**
 * The word on a blow. Its letters fall one after another, each landing with a squash; a Jackpot has
 * turning rays behind it. Letters, outlines and rays are painted once ahead of time and only moved.
 */
import { displayFont, INK } from '../shared/theme';
import type { Stage } from '../shared/layout';
import type { HitGrade } from '../shared/types';
import { clamp, easeInOut, easeOutBack, easeOutCubic, TAU, withAlpha, type Ctx } from './fxMath';
import { wordSize } from './fxShowcase';
import { makeCanvas, remember } from './geodeUtil';
import { Label } from './label';

interface Look {
  text: string;
  /** Against the size of GOOD. */
  scale: number;
  fill: readonly [string, string, string];
  /** Seconds between one letter and the next. */
  apart: number;
  life: number;
  lean: number;
}

const LOOKS: Record<HitGrade, Look> = {
  MISS: { text: 'MISS', scale: 0.95, fill: ['#FFB095', '#FF7A55', '#D23A22'], apart: 0, life: 0.45, lean: 0.05 },
  GOOD: { text: 'GOOD', scale: 1.08, fill: ['#FFF09A', '#FFD23C', '#F08C10'], apart: 0, life: 0.45, lean: -0.05 },
  PERFECT: { text: 'PERFECT!', scale: 1.7, fill: ['#C8FFD8', '#3FF08C', '#0AA04C'], apart: 0.013, life: 0.5, lean: -0.06 },
  JACKPOT: { text: 'JACKPOT!', scale: 2.1, fill: ['#FFF7A0', '#FFB62A', '#F2500C'], apart: 0.018, life: 0.58, lean: -0.075 },
};
const ORDER: readonly HitGrade[] = ['GOOD', 'PERFECT', 'JACKPOT', 'MISS'];
/** How long one letter falls. */
const FALL = 0.075;
const OUTLINE = 5;
const RAYS = 288;

interface Letters {
  /** Two rows: every letter's dark block above, its bright face below. */
  img: HTMLCanvasElement;
  dpr: number;
  size: number;
  high: number;
  /** Each letter: where it is cut from, how wide its cut is, and where its middle stands in the word. */
  cut: number[];
  wide: number[];
  at: number[];
}

const words = new Map<string, Letters>();
let sun: HTMLCanvasElement | null = null;

/** Room for the word between the buttons down both sides. */
const roomFor = (stage: Stage): number => stage.w - 132;

function lettersOf(grade: HitGrade, stage: Stage, dpr: number): Letters {
  const look = LOOKS[grade];
  const base = wordSize(stage) * look.scale;
  const key = `${grade}|${base.toFixed(1)}|${dpr}|${stage.w}`;
  const hit = words.get(key);
  if (hit) return hit;
  // measured generously, then fitted: Lilita One is about half an em to the letter
  const size = Math.min(base, (roomFor(stage) - OUTLINE * 2) / (look.text.length * 0.53));
  const pad = OUTLINE + 4;
  const depth = Math.max(3, size * 0.11);
  const high = Math.ceil(size * 1.04 + pad * 2 + depth);
  const cellMax = Math.ceil(size * 0.95 + pad * 2);
  const img = makeCanvas(Math.ceil(cellMax * look.text.length * dpr), Math.ceil(high * 2 * dpr));
  const c = img.getContext('2d')!;
  c.scale(dpr, dpr);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.font = displayFont(size);
  const total = c.measureText(look.text).width;
  const y = (high - depth) / 2;
  const g = c.createLinearGradient(0, high + y - size * 0.42, 0, high + y + size * 0.42);
  g.addColorStop(0, look.fill[0]);
  g.addColorStop(0.42, look.fill[1]);
  g.addColorStop(1, look.fill[2]);
  const made: Letters = { img, dpr, size, high, cut: [], wide: [], at: [] };
  for (let i = 0; i < look.text.length; i++) {
    const ch = look.text[i]!;
    const own = c.measureText(ch).width;
    const x = cellMax * (i + 0.5);
    made.cut.push(cellMax * i);
    made.wide.push(cellMax);
    made.at.push(c.measureText(look.text.slice(0, i + 1)).width - own / 2 - total / 2);
    c.strokeStyle = INK;
    c.lineWidth = OUTLINE * 2;
    for (let d = depth; d >= 0; d -= 1.5) c.strokeText(ch, x, y + d);
    // a coloured edge under the face gives the letter thickness
    c.fillStyle = look.fill[2];
    c.strokeStyle = look.fill[2];
    c.lineWidth = 1.5;
    c.save();
    c.translate(0, high);
    c.globalAlpha = 0.7;
    c.fillText(ch, x, y + depth * 0.45);
    c.globalAlpha = 1;
    c.restore();
    c.fillStyle = g;
    c.fillText(ch, x, high + y);
    // a crisp light along the top of the letter
    c.save();
    c.beginPath();
    c.rect(cellMax * i, high, cellMax, y - size * 0.1);
    c.clip();
    c.fillStyle = 'rgba(255,255,255,0.34)';
    c.fillText(ch, x, high + y);
    c.restore();
  }
  return remember(words, key, made, 12);
}

/** A sunburst of gold and orange, fading before its edge. */
function sunSprite(): HTMLCanvasElement {
  if (sun) return sun;
  const img = makeCanvas(RAYS, RAYS);
  const c = img.getContext('2d')!;
  const m = RAYS / 2;
  c.translate(m, m);
  const fade = (color: string, a: number): CanvasGradient => {
    const g = c.createRadialGradient(0, 0, m * 0.12, 0, 0, m);
    g.addColorStop(0, withAlpha(color, a));
    g.addColorStop(0.55, withAlpha(color, a * 0.8));
    g.addColorStop(1, withAlpha(color, 0));
    return g;
  };
  const fills = [fade('#FFE45C', 0.95), fade('#FF8A1E', 0.9)];
  const n = 20;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const half = i % 2 ? 0.085 : 0.115;
    c.fillStyle = fills[i % 2]!;
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, m * (i % 2 ? 0.86 : 1), a - half, a + half);
    c.closePath();
    c.fill();
  }
  c.fillStyle = fade('#FFB62A', 0.5);
  c.fillRect(-m, -m, RAYS, RAYS);
  return (sun = img);
}

/** Paint everything a blow may say, ahead of time. Safe to be cut short: it goes on where it left off. */
export function warmGrades(stage: Stage, dpr: number): void {
  for (const grade of ORDER) lettersOf(grade, stage, dpr);
  sunSprite();
}

const SUB_LIFE = 0.62;
const SUB_W = 260;
const SUB_H = 26;

/** The verdict on the last blow, with a short line under the rock when there is more to say. */
export class GradeWord {
  private grade: HitGrade | null = null;
  private age = 9;
  private sub = '';
  private written = '';
  private dpr = 0;
  private readonly label = new Label();

  say(grade: HitGrade, sub: string): void {
    this.grade = grade;
    this.sub = sub;
    this.age = 0;
  }

  clear(): void {
    this.grade = null;
  }

  update(dt: number): void {
    this.age += dt;
    if (this.age > SUB_LIFE) this.grade = null;
  }

  private writeSub(dpr: number): void {
    this.written = this.sub;
    this.label.paint(SUB_W, SUB_H, dpr, (c) => {
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineJoin = 'round';
      let size = 17;
      c.font = displayFont(size);
      const wide = c.measureText(this.sub).width;
      if (wide > SUB_W - 10) c.font = displayFont((size *= (SUB_W - 10) / wide));
      c.strokeStyle = INK;
      c.lineWidth = 6;
      c.strokeText(this.sub, 0, 0);
      c.fillStyle = '#FFF2CC';
      c.fillText(this.sub, 0, 0);
    });
  }

  draw(ctx: Ctx, stage: Stage, dpr: number, foot: number, calm: boolean): void {
    if (this.dpr !== dpr) {
      this.dpr = dpr;
      this.written = '';
      this.label.reserve(SUB_W, SUB_H, dpr); // its canvas is found with the first frame, not inside a blow
    }
    if (!this.grade) return;
    const { x, y, r } = stage.geode;
    if (this.sub) {
      if (this.written !== this.sub) this.writeSub(dpr);
      ctx.save();
      const pop = calm ? 1 : easeOutBack(clamp(this.age / 0.16, 0, 1), 2.4) * 0.35 + 0.65;
      ctx.globalAlpha *= clamp(this.age / 0.08, 0, 1) * clamp((SUB_LIFE - this.age) / 0.15, 0, 1);
      ctx.translate(x, foot);
      ctx.scale(pop, pop);
      this.label.draw(ctx, 0, 0);
      ctx.restore();
    }
    const look = LOOKS[this.grade];
    if (this.age < look.life) this.word(ctx, look, lettersOf(this.grade, stage, dpr), x, y - r * 0.44, r, calm);
  }

  private word(ctx: Ctx, look: Look, l: Letters, x: number, y: number, r: number, calm: boolean): void {
    const age = this.age;
    const n = l.at.length;
    const landed = look.apart * (n - 1) + FALL;
    const out = clamp((age - look.life + 0.14) / 0.14, 0, 1);
    // once read, it climbs out of the way: the middle of the stage is for the crystal
    const climb = calm ? 0 : easeInOut(clamp((age - landed - 0.14) / 0.24, 0, 1)) * r * 0.34;
    const base = ctx.globalAlpha;
    ctx.save();
    ctx.translate(x, y - climb);
    // rays behind the loudest word; they are gone before the shell has opened far
    const shine = clamp((age - 0.02) / 0.06, 0, 1) * (1 - easeOutCubic(clamp((age - 0.27) / 0.17, 0, 1)));
    if (look.apart > 0.015 && shine > 0.01) {
      const open = easeOutBack(clamp((age - 0.02) / 0.2, 0, 1), 1.6);
      const spread = (Math.abs(l.at[0]!) * 2 + l.size) * 0.66 * open;
      ctx.save();
      ctx.globalAlpha = base * 0.92 * shine;
      ctx.scale(1, 0.52);
      if (!calm) ctx.rotate(age * 1.5);
      ctx.drawImage(sunSprite(), -spread, -spread, spread * 2, spread * 2);
      ctx.restore();
    }
    // the whole word kicks as its last letter lands, and settles into its tilt
    const late = age - landed;
    const kick = calm || late < 0 || !look.apart ? 0 : 0.11 * Math.exp(-late * 15) * Math.cos(late * 30);
    ctx.rotate(calm ? 0 : look.lean * (1 + kick * 4));
    const s = (1 + kick) * (1 + out * 0.12);
    ctx.scale(s, s);
    const { img, dpr, high } = l;
    // every dark block first, so no letter's outline ever cuts into its neighbour's face
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < n; i++) {
        const t = age - look.apart * i;
        if (t < 0 && !calm) continue;
        const k = calm ? 1 : clamp(t / FALL, 0, 1);
        const q = t - FALL;
        const squash = calm || q < 0 ? 0 : Math.exp(-q * 17) * Math.cos(q * 38) * 0.2;
        const big = 1 + (look.apart ? 0.85 : 0.7) * (1 - k * k);
        const w = l.wide[i]!;
        const dw = w * big * (1 + squash);
        const dh = high * big * (1 - squash);
        ctx.globalAlpha = base * clamp(0.35 + t / 0.045, 0, 1) * (1 - out);
        ctx.drawImage(
          img, l.cut[i]! * dpr, row * high * dpr, w * dpr, high * dpr,
          l.at[i]! - dw / 2, high / 2 - dh - (1 - k) * l.size * 0.3, dw, dh,
        );
      }
    }
    ctx.restore();
    ctx.globalAlpha = base;
  }
}
