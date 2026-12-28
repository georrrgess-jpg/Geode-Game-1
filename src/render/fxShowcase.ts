/**
 * The words about a find. They live in the band of news above the rock, never on it: "Upgraded" while a
 * disguised shell gives way, then the find's rank. There are only a handful of them, so each is painted
 * once, ahead of time, and then only moved. (The verdict on the blow, before them, is fxGrade.ts.)
 */
import { displayFont, INK } from '../shared/theme';
import { clamp, easeInOut, easeOutCubic, sparkle, type Ctx } from './fxMath';
import { glowSprite } from './fxSprites';
import { makeCanvas, remember } from './geodeUtil';

export type ShowWord = 'upgraded' | 'rare' | 'epic' | 'mythic' | 'golden' | 'radiant' | 'mega' | 'new' | 'best';

interface WordLook {
  text: string;
  /** Height of the letters, CSS px. */
  size: number;
  fill: readonly [string, string];
  /** A stamp sits on a solid plate instead of having letters of its own depth. */
  stamp?: boolean;
}

const LOOKS: Record<ShowWord, WordLook> = {
  upgraded: { text: 'Upgraded', size: 28, fill: ['#8DFFF0', '#14B8AE'] },
  rare: { text: 'Rare', size: 26, fill: ['#C4EAFF', '#2F92F5'] },
  epic: { text: 'Epic', size: 32, fill: ['#FFFFFF', '#CF9BFF'] },
  mythic: { text: 'Mythic', size: 38, fill: ['#FFF07A', '#FF7A1E'] },
  golden: { text: 'Golden', size: 34, fill: ['#FFF6A8', '#FFAE12'] },
  radiant: { text: 'Radiant', size: 36, fill: ['#FFFFFF', '#FFD25A'] },
  mega: { text: 'Mega', size: 36, fill: ['#FFF3A0', '#FF9A1C'] },
  new: { text: 'New', size: 15, fill: ['#FFE98A', '#FFB21A'], stamp: true },
  best: { text: 'New best', size: 15, fill: ['#FFE98A', '#FFB21A'], stamp: true },
};

/** A great word has its own way of coming: struck letter by letter, written by a point of light, or filled like a mould. */
const STAMPED = 0.06;
const WRITTEN = 0.62;
const POURED = 0.32;
/** Where each letter of a word begins on its picture (css px), and where the last one ends. */
const cuts = new Map<ShowWord, number[]>();

const OUTLINE = 5;
const sprites = new Map<string, HTMLCanvasElement>();

function wordSprite(word: ShowWord, dpr: number): HTMLCanvasElement {
  const look = LOOKS[word];
  const { size } = look;
  const key = `${word}|${dpr}`;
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
  if (word === 'mythic') {
    const from = x - c.measureText(look.text).width / 2;
    const at = [0];
    for (let i = 1; i < look.text.length; i++) at.push(from + c.measureText(look.text.slice(0, i)).width);
    cuts.set(word, [...at, w]);
  }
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

/** Paint the words ahead of time. */
export function warmWords(dpr: number): void {
  for (const word of Object.keys(LOOKS) as ShowWord[]) wordSprite(word, dpr);
}

/** What a word says and the room it takes at rest, CSS px. */
export function wordBox(word: ShowWord, dpr: number, maxWidth = Infinity): { text: string; w: number; h: number } {
  const img = wordSprite(word, dpr);
  const k = Math.min(1, (maxWidth * dpr) / img.width) / dpr;
  return { text: LOOKS[word].text, w: img.width * k, h: img.height * k };
}

/** One word, `age` seconds after it was said: it pops in, lands, and lifts away. */
export function drawWord(
  ctx: Ctx, word: ShowWord, dpr: number, x: number, y: number, age: number, life: number, calm: boolean, maxWidth = Infinity, lean = 0,
): void {
  if (age < 0 || age >= life) return;
  const img = wordSprite(word, dpr);
  const w = img.width / dpr;
  const h = img.height / dpr;
  let s = Math.min(1, maxWidth / w);
  if (!calm && COMES[word]) return comeIn(ctx, word, img, dpr, x, y, w, h, s, age, life);
  let squash = 0;
  if (calm) s *= 0.9 + 0.1 * easeOutCubic(clamp(age / 0.15, 0, 1));
  else if (age < 0.08) s *= 0.6 + 0.46 * (age / 0.08);
  else squash = Math.exp(-(age - 0.08) * 15) * Math.cos((age - 0.08) * 34) * 0.06;
  const out = clamp((age - life + 0.13) / 0.13, 0, 1);
  ctx.save();
  ctx.globalAlpha *= clamp(0.45 + age / 0.05, 0, 1) * (1 - out);
  ctx.translate(x, y - out * 4);
  ctx.rotate(calm ? 0 : lean);
  ctx.scale(s * (1 + squash), s * (1 - squash));
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();
}

const COMES: Partial<Record<ShowWord, 'stamped' | 'written' | 'poured'>> = { mythic: 'stamped', radiant: 'written', golden: 'poured' };

function comeIn(
  ctx: Ctx, word: ShowWord, img: HTMLCanvasElement, dpr: number, x: number, y: number, w: number, h: number, s: number, age: number, life: number,
): void {
  const out = clamp((age - life + 0.13) / 0.13, 0, 1);
  const base = ctx.globalAlpha * (1 - out);
  ctx.save();
  ctx.translate(x, y - out * 4);
  ctx.scale(s, s);
  const way = COMES[word];
  const at = cuts.get(word);
  if (way === 'stamped' && at) {
    const n = at.length - 1;
    for (let i = 0; i < n; i++) {
      const t = age - i * STAMPED;
      if (t <= 0) break;
      const k = clamp(t / 0.08, 0, 1);
      // each comes down from above the page, bites, and the word shivers under it
      const big = 1 + 0.75 * (1 - k) * (1 - k);
      const jolt = t < 0.2 ? Math.sin(t * 60) * Math.exp(-t * 22) * 1.6 : 0;
      const left = at[i]!;
      const wide = at[i + 1]! - left;
      ctx.save();
      ctx.globalAlpha = base * clamp(t / 0.03, 0, 1);
      ctx.translate(left + wide / 2 - w / 2, jolt);
      ctx.scale(big, big);
      ctx.drawImage(img, left * dpr, 0, wide * dpr, h * dpr, -wide / 2, -h / 2, wide, h);
      ctx.restore();
      if (t < 0.16) {
        const g = h * (0.5 + t * 2);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = base * (1 - t / 0.16) * 0.7;
        ctx.drawImage(glowSprite('#FFB54A'), left + wide / 2 - w / 2 - g, -g, g * 2, g * 2);
        ctx.globalCompositeOperation = 'source-over';
      }
    }
  } else if (way === 'written') {
    const k = easeInOut(clamp(age / WRITTEN, 0, 1));
    const to = w * k;
    ctx.globalAlpha = base;
    if (to > 1) ctx.drawImage(img, 0, 0, to * dpr, h * dpr, -w / 2, -h / 2, to, h);
    if (k < 1) {
      // the pen: a point of light that dips and rises along the letters
      const px = to - w / 2;
      const py = Math.sin(k * 26) * h * 0.24;
      const g = h * 0.62;
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(glowSprite('#FFF0B8'), px - g, py - g, g * 2, g * 2);
      ctx.globalCompositeOperation = 'source-over';
      sparkle(ctx, px, py, h * 0.36, '#FFFFFF', age * 3);
    }
  } else {
    const k = clamp(age / POURED, 0, 1);
    const from = h * (1 - easeOutCubic(k));
    // the letters fill from below, as a mould does
    ctx.globalAlpha = base * 0.28 * clamp(age / 0.06, 0, 1);
    if (k < 1) ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.globalAlpha = base;
    if (h - from > 1) ctx.drawImage(img, 0, from * dpr, w * dpr, (h - from) * dpr, -w / 2, -h / 2 + from, w, h - from);
  }
  ctx.restore();
}
