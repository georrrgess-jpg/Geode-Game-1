/**
 * The words about a find. They live in the band of news above the rock, never on it: "Upgraded" while a
 * disguised shell gives way, then the find's rank. There are only a handful of them, so each is painted
 * once, ahead of time, and then only moved. (The verdict on the blow, before them, is fxGrade.ts.)
 */
import { displayFont, INK } from '../shared/theme';
import { clamp, easeInOut, easeOutCubic, sparkle, type Ctx } from './fxMath';
import { glowSprite } from './fxSprites';
import { makeCanvas, remember } from './geodeUtil';

export type ShowWord = 'upgraded' | 'rare' | 'epic' | 'mythic' | 'golden' | 'radiant' | 'mega' | 'new' | 'best' | 'shelf';

interface WordLook {
  text: string;
  /** Height of the letters, CSS px. */
  size: number;
  fill: readonly [string, string];
  /** A stamp sits on a solid plate instead of having letters of its own depth. */
  stamp?: boolean;
  /** A second line under the first, on a stamp. */
  under?: string;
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
  // the first of its kind: it is going to stand in the cabinet
  shelf: { text: 'New for', under: 'your shelf', size: 12, fill: ['#FFF3A6', '#FFB21A'], stamp: true },
};

/** A great word has its own way of coming: written by a point of light, or filled like a mould. */
const WRITTEN = 0.62;
const POURED = 0.32;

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
  const lines = look.under ? 2 : 1;
  let wide = Math.max(look.text.length, look.under?.length ?? 0) * size * 0.62;
  if (probe) {
    probe.font = displayFont(size);
    wide = Math.max(probe.measureText(look.text).width, look.under ? probe.measureText(look.under).width : 0);
  }
  const w = Math.ceil(wide + pad * 2);
  const h = Math.ceil(size * (look.stamp ? 1.1 * lines : 1.02) + pad * 2 + depth);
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
    c.fillText(look.text, x, y + size * (look.under ? -0.48 : 0.04));
    if (look.under) c.fillText(look.under, x, y + size * 0.54);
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
  return { text: LOOKS[word].under ? `${LOOKS[word].text} ${LOOKS[word].under}` : LOOKS[word].text, w: img.width * k, h: img.height * k };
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
  else if (word === 'shelf' && age < 0.13) s *= 1 + 0.7 * (1 - age / 0.13) ** 2; // it comes down on the plate from above
  else if (age < 0.08) s *= 0.6 + 0.46 * (age / 0.08);
  else squash = Math.exp(-(age - 0.08) * 15) * Math.cos((age - 0.08) * 34) * 0.06;
  const out = clamp((age - life + 0.13) / 0.13, 0, 1);
  ctx.save();
  ctx.globalAlpha *= clamp(0.45 + age / 0.05, 0, 1) * (1 - out);
  // (large as it falls, the shelf's stamp reaches out to the right only: the name beside it is never covered)
  ctx.translate(x + (word === 'shelf' ? (w * Math.max(0, s - 1)) / 2 : 0), y - out * 4);
  ctx.rotate(calm ? 0 : lean);
  ctx.scale(s * (1 + squash), s * (1 - squash));
  const flare = word === 'mythic' && !calm ? 1 - age / 0.45 : 0;
  if (flare > 0) {
    // it comes in a burst of light
    const base = ctx.globalAlpha;
    const [gw, gh] = [w * (1.5 - 0.4 * flare), h * 2.1];
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = base * flare * 0.9;
    ctx.drawImage(glowSprite('#FFB54A'), -gw / 2, -gh / 2, gw, gh);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = base;
  }
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();
}

const COMES: Partial<Record<ShowWord, 'written' | 'poured'>> = { radiant: 'written', golden: 'poured' };

function comeIn(
  ctx: Ctx, word: ShowWord, img: HTMLCanvasElement, dpr: number, x: number, y: number, w: number, h: number, s: number, age: number, life: number,
): void {
  const out = clamp((age - life + 0.13) / 0.13, 0, 1);
  const base = ctx.globalAlpha * (1 - out);
  ctx.save();
  ctx.translate(x, y - out * 4);
  ctx.scale(s, s);
  const way = COMES[word];
  if (way === 'written') {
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
