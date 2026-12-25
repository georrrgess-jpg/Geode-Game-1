/**
 * The words of a break. The verdict slams across the rock at the blow, "Upgraded!" lands while a
 * disguised shell gives way, and a great find's rank follows as the crystal comes to the lens. There
 * are only a handful of them, so each is painted once, ahead of time, and then only moved.
 */
import { displayFont, INK } from '../shared/theme';
import type { Stage } from '../shared/layout';
import { clamp, easeOutCubic, type Ctx } from './fxMath';
import { makeCanvas, remember } from './geodeUtil';
import { Label } from './label';

export type ShowWord =
  | 'miss' | 'good' | 'perfect' | 'jackpot' | 'upgraded' | 'rare' | 'epic' | 'mythic' | 'golden' | 'radiant' | 'new' | 'best';

interface WordLook {
  text: string;
  /** Against the size of GOOD. */
  scale: number;
  fill: readonly [string, string];
  /** A stamp sits on a solid plate instead of having letters of its own depth. */
  stamp?: boolean;
}

const LOOKS: Record<ShowWord, WordLook> = {
  miss: { text: 'MISS', scale: 0.95, fill: ['#FF8A66', '#D23A22'] },
  good: { text: 'GOOD', scale: 1, fill: ['#FFD23C', '#F39A12'] },
  perfect: { text: 'PERFECT!', scale: 1.6, fill: ['#3FF08C', '#0BA850'] },
  jackpot: { text: 'JACKPOT!', scale: 2, fill: ['#FFA22A', '#F2500C'] },
  upgraded: { text: 'UPGRADED!', scale: 1.28, fill: ['#8DFFF0', '#14B8AE'] },
  rare: { text: 'RARE!', scale: 1.35, fill: ['#A6E2FF', '#1E90F0'] },
  epic: { text: 'EPIC!', scale: 1.5, fill: ['#FFFFFF', '#CF9BFF'] },
  mythic: { text: 'MYTHIC!', scale: 1.5, fill: ['#FFF07A', '#FF7A1E'] },
  golden: { text: 'GOLDEN!', scale: 1.45, fill: ['#FFF6A8', '#FFAE12'] },
  radiant: { text: 'RADIANT!', scale: 1.45, fill: ['#FFFFFF', '#FFD25A'] },
  new: { text: 'NEW!', scale: 0, fill: ['#FFE98A', '#FFB21A'], stamp: true },
  best: { text: 'NEW BEST!', scale: 0, fill: ['#FFE98A', '#FFB21A'], stamp: true },
};

const VERDICTS: readonly ShowWord[] = ['good', 'perfect', 'jackpot', 'miss'];
const RANKS: readonly ShowWord[] = ['rare', 'epic', 'mythic', 'golden', 'radiant', 'upgraded', 'new', 'best'];

const STAMP_SIZE = 15;
const OUTLINE = 5;
const sprites = new Map<string, HTMLCanvasElement>();

/** The size of GOOD on this stage. */
export function wordSize(stage: Stage): number {
  return Math.min(stage.w * 0.092, stage.geode.r * 0.42, 44);
}

function wordSprite(word: ShowWord, base: number, dpr: number): HTMLCanvasElement {
  const look = LOOKS[word];
  const size = look.stamp ? STAMP_SIZE : base * look.scale;
  const key = `${word}|${size.toFixed(1)}|${dpr}`;
  const hit = sprites.get(key);
  if (hit) return hit;
  const pad = look.stamp ? 7 : OUTLINE + 3;
  const depth = look.stamp ? 0 : Math.max(3, size * 0.1);
  // measured generously: Lilita One is about half an em to the letter
  const probe = sprites.values().next().value?.getContext('2d') ?? null;
  let wide = look.text.length * size * 0.62;
  if (probe) {
    probe.font = displayFont(size);
    wide = probe.measureText(look.text).width;
  }
  const w = Math.ceil(wide + pad * 2);
  const h = Math.ceil(size * (look.stamp ? 1.1 : 1.02) + pad * 2 + depth);
  const canvas = makeCanvas(Math.ceil(w * dpr), Math.ceil(h * dpr));
  const c = canvas.getContext('2d')!;
  c.scale(dpr, dpr);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.font = displayFont(size);
  const x = w / 2;
  const y = (h - depth) / 2;
  const g = c.createLinearGradient(0, y - size * 0.42, 0, y + size * 0.42);
  g.addColorStop(0, look.fill[0]);
  g.addColorStop(1, look.fill[1]);
  if (look.stamp) {
    c.beginPath();
    c.roundRect(2, 2, w - 4, h - 4, 7);
    c.fillStyle = g;
    c.fill();
    c.lineWidth = 2.5;
    c.strokeStyle = INK;
    c.stroke();
    c.beginPath();
    c.roundRect(5, 5, w - 10, h - 10, 4);
    c.lineWidth = 1.2;
    c.strokeStyle = 'rgba(120,52,6,0.55)';
    c.stroke();
    c.fillStyle = '#5A1E06';
    c.fillText(look.text, x, y + size * 0.04);
  } else {
    c.strokeStyle = INK;
    c.lineWidth = OUTLINE * 2;
    for (let d = depth; d >= 0; d -= 1.5) c.strokeText(look.text, x, y + d);
    c.fillStyle = g;
    c.fillText(look.text, x, y);
    // a crisp light on the upper half, thin enough to leave the colour solid
    c.save();
    c.beginPath();
    c.rect(0, 0, w, y - size * 0.06);
    c.clip();
    c.fillStyle = 'rgba(255,255,255,0.2)';
    c.fillText(look.text, x, y);
    c.restore();
  }
  return remember(sprites, key, canvas, 28);
}

/** Paint the words ahead of time; `late` ones only show some way into a break. */
export function warmWords(stage: Stage, dpr: number, late: boolean): void {
  for (const word of late ? RANKS : VERDICTS) wordSprite(word, wordSize(stage), dpr);
}

/** One word, `age` seconds after it was said: slams in from large, lands, and lifts away. */
export function drawWord(
  ctx: Ctx, word: ShowWord, stage: Stage, dpr: number, x: number, y: number, age: number, life: number, calm: boolean,
  maxWidth = Infinity, lean = -0.05,
): void {
  if (age < 0 || age >= life) return;
  const img = wordSprite(word, wordSize(stage), dpr);
  const w = img.width / dpr;
  const h = img.height / dpr;
  let s = Math.min(1, maxWidth / w);
  let squash = 0;
  if (calm) s *= 0.9 + 0.1 * easeOutCubic(clamp(age / 0.15, 0, 1));
  else if (age < 0.08) s *= 1.8 - 0.8 * (age / 0.08) ** 2;
  else squash = Math.exp(-(age - 0.08) * 15) * Math.cos((age - 0.08) * 34) * 0.13;
  const out = clamp((age - life + 0.13) / 0.13, 0, 1);
  ctx.save();
  ctx.globalAlpha *= clamp(0.45 + age / 0.05, 0, 1) * (1 - out);
  ctx.translate(x, y - out * h * 0.22);
  ctx.rotate(calm ? 0 : lean);
  ctx.scale(s * (1 + squash), s * (1 - squash));
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();
}

const VERDICT_LIFE = 0.45;
const SUB_LIFE = 0.6;
const SUB_W = 260;
const SUB_H = 26;

/** The verdict on the last blow, with a short line under the rock when there is more to say. */
export class Verdict {
  private word: ShowWord | null = null;
  private age = 9;
  private sub = '';
  private written = '';
  private dpr = 0;
  private readonly label = new Label();

  say(word: ShowWord, sub: string): void {
    this.word = word;
    this.sub = sub;
    this.age = 0;
  }

  clear(): void {
    this.word = null;
  }

  update(dt: number): void {
    this.age += dt;
    if (this.age > SUB_LIFE) this.word = null;
  }

  draw(ctx: Ctx, stage: Stage, dpr: number, foot: number, calm: boolean): void {
    if (this.dpr !== dpr) {
      this.dpr = dpr;
      this.written = '';
      this.label.reserve(SUB_W, SUB_H, dpr); // its canvas is found with the first frame, not inside a blow
    }
    if (!this.word) return;
    const { x, y, r } = stage.geode;
    if (this.sub) {
      if (this.written !== this.sub) {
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
      ctx.save();
      ctx.globalAlpha *= clamp(this.age / 0.08, 0, 1) * clamp((SUB_LIFE - this.age) / 0.15, 0, 1);
      this.label.draw(ctx, x, foot);
      ctx.restore();
    }
    // across the upper third of the rock, and clear of the buttons down both sides
    drawWord(ctx, this.word, stage, dpr, x, y - r * 0.42, this.age, VERDICT_LIFE, calm, stage.w - 140);
  }
}
