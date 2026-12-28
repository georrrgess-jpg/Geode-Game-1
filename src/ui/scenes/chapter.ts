/**
 * Five ticks of a place: a page of the travel book is stamped, the hammer stand is put together in three knocks,
 * and the place's egg comes down into its nest. (Three ticks are a moment over the bench: moment.ts.)
 */
import { getTier } from '../../data/catalog';
import { drawSprite, sprite } from '../../render/sprites';
import { ROOM } from '../../render/hammerSheets';
import { sparkle } from '../art';
import type { UiContext } from '../dom';
import { buddyIcon, hammerIcon } from '../icons';
import { baked } from '../prizeStage';
import { clamp01, RUG, settle, spotIn, underneath, type BigScene, type Ctx } from './hall';

const FIRST = 0.4;
const EACH = 0.15;
const KNOCKS = [1.25, 1.42, 1.59] as const;
const EGG = 1.95;
/** The stand in three pieces, from its foot up: where each begins and ends in the picture. */
const PIECES = [[0.5, 1], [0.32, 0.5], [0, 0.32]] as const;
const BOOK_W = 640;
const BOOK_H = 380;
/** Where the stamps go on the right page, in the book's own measure. */
const SEATS = [[400, 128], [485, 128], [570, 128], [442, 226], [528, 226]] as const;

/** The open travel book, painted once: leather, two pages, faint lines and rings for the stamps. */
const book = (): HTMLCanvasElement => baked('travel-book', BOOK_W, BOOK_H, (c) => {
  const slab = (x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient): void => {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fillStyle = fill;
    c.fill();
  };
  const leather = c.createLinearGradient(0, 0, 0, BOOK_H);
  leather.addColorStop(0, '#A8552A');
  leather.addColorStop(0.5, '#7A3517');
  leather.addColorStop(1, '#4E1E0C');
  slab(4, 6, 632, 368, 22, '#2A130C');
  slab(8, 10, 624, 360, 19, leather);
  c.strokeStyle = '#FFC53F';
  c.lineWidth = 3;
  c.beginPath();
  c.roundRect(15, 17, 610, 346, 13);
  c.stroke();
  for (let i = 3; i >= 0; i--) {
    const g = c.createLinearGradient(0, 0, BOOK_W, 0);
    g.addColorStop(0, i ? '#E0C48E' : '#FFF4DC');
    g.addColorStop(0.44, i ? '#D3B47A' : '#FBE8C2');
    g.addColorStop(0.5, '#B88F52');
    g.addColorStop(0.56, i ? '#D3B47A' : '#FBE8C2');
    g.addColorStop(1, i ? '#E0C48E' : '#FFF4DC');
    slab(26 - i * 2, 26 + i * 3, 588 + i * 4, 316, 9, g);
  }
  c.strokeStyle = 'rgba(122,53,23,0.28)';
  c.lineWidth = 2;
  for (const x of [40, 334]) {
    c.beginPath();
    c.roundRect(x, 40, 266, 288, 6);
    c.stroke();
  }
  for (const [x, y] of SEATS) {
    c.beginPath();
    c.setLineDash([7, 6]);
    c.arc(x, y, 33, 0, Math.PI * 2);
    c.stroke();
  }
  c.setLineDash([]);
  c.strokeStyle = 'rgba(122,53,23,0.4)';
  c.lineWidth = 4;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(392, 292);
  c.bezierCurveTo(430, 276, 455, 306, 490, 290);
  c.bezierCurveTo(520, 278, 540, 300, 572, 288);
  c.stroke();
});

/** A stamp of red wax with a tick pressed into it. */
const seal = (): HTMLCanvasElement => baked('travel-seal', 128, 128, (c) => {
  c.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const r = 53 + Math.sin(i * 2.6) * 3.5 + Math.sin(i * 1.3) * 2.5;
    c.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
  }
  const wax = c.createRadialGradient(46, 40, 4, 64, 64, 60);
  wax.addColorStop(0, '#FF9A8A');
  wax.addColorStop(0.35, '#E5324A');
  wax.addColorStop(1, '#8E1226');
  c.fillStyle = wax;
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = '#4A0914';
  c.stroke();
  c.beginPath();
  c.arc(64, 64, 38, 0, Math.PI * 2);
  c.lineWidth = 3;
  c.strokeStyle = 'rgba(74,9,20,0.55)';
  c.stroke();
  c.lineCap = c.lineJoin = 'round';
  for (const [dy, ink, wide] of [[3, '#6E0D1D', 13], [0, '#FFE1B0', 11]] as const) {
    c.beginPath();
    c.moveTo(45, 66 + dy);
    c.lineTo(58, 79 + dy);
    c.lineTo(84, 49 + dy);
    c.lineWidth = wide;
    c.strokeStyle = ink;
    c.stroke();
  }
});

/** One piece of the stand comes straight down and stays: wood knocks, it does not bounce. */
function piece(ctx: Ctx, img: HTMLImageElement, i: number, x: number, top: number, wide: number, age: number): void {
  const [from, to] = PIECES[i]!;
  const p = clamp01((age - KNOCKS[i]! + 0.12) / 0.12);
  if (p <= 0) return;
  const high = wide / 2;
  ctx.globalAlpha = clamp01(p * 3);
  ctx.drawImage(img, 0, img.height * from, img.width, img.height * (to - from),
    x - wide / 2, top + high * from - (1 - p * p) * wide * 0.4, wide, high * (to - from) + 0.5);
  ctx.globalAlpha = 1;
}

export function chapterScene(_ui: UiContext, place: number, calm: boolean): BigScene {
  const t = getTier(place);
  return {
    kicker: 'Chapter complete',
    title: t.place,
    lines: ['All five done. Its hammer stand and its egg are yours.'],
    chips: [{ icon: hammerIcon(), word: 'Hammer stand' }, { icon: buddyIcon(), word: 'Place egg' }],
    hue: '#FFC53F',
    strikeAt: EGG,
    art: ['hammer/shop_', 'land/road_egg'],
    warm: [`map/${place}`],
    sounds: [
      ...SEATS.map((_, i) => [FIRST + i * EACH, 'roadStamp'] as const),
      ...KNOCKS.map((at) => [at, 'press'] as const), [EGG, 'eggLand'],
    ],
    paint(ctx, time, w, h, seconds) {
      const s = spotIn(w, h);
      const age = calm ? 9 : seconds;
      const wide = s.r * 1.96;
      const high = wide * (BOOK_H / BOOK_W);
      const foot = s.y + s.r * (RUG + 0.16);

      // ---- the book, held open over the rug
      const lay = clamp01(age / 0.28);
      const jolt = SEATS.reduce((sum, _, i) => sum + settle(age - FIRST - i * EACH), 0);
      ctx.save();
      ctx.translate(s.x, s.y - s.r * 0.98 + high / 2 + (1 - lay) * s.r * 0.2 + (calm ? 0 : jolt * s.r * 0.018));
      ctx.globalAlpha = lay;
      const k = (wide / BOOK_W) * (0.9 + 0.1 * lay);
      ctx.scale(k, k);
      ctx.drawImage(book(), -BOOK_W / 2, -BOOK_H / 2);
      ctx.translate(-BOOK_W / 2, -BOOK_H / 2);
      drawSprite(ctx, `map/${place}`, 173, 182, 236);
      SEATS.forEach(([x, y], i) => {
        const p = clamp01((age - FIRST - i * EACH + 0.1) / 0.1);
        if (p <= 0) return;
        const size = 78 * (1.55 - 0.55 * p * p);
        ctx.save();
        ctx.globalAlpha = clamp01(p * 2);
        ctx.translate(x, y);
        ctx.rotate([-0.2, 0.12, -0.08, 0.16, -0.12][i]!);
        ctx.drawImage(seal(), -size / 2, -size / 2, size, size);
        ctx.restore();
      });
      ctx.restore();

      // ---- the stand
      const standX = s.x - s.r * 0.5;
      const standW = s.r * 1.3;
      const img = sprite(ROOM.stand);
      const top = foot - standW * 0.42;
      if (img && age > KNOCKS[0] - 0.12) {
        underneath(ctx, standX, foot, standW * 0.4);
        PIECES.forEach((_, i) => piece(ctx, img, i, standX, top, standW, age));
        KNOCKS.forEach((at) => {
          const since = age - at;
          if (calm || since <= 0 || since > 0.4) return;
          for (const side of [-1, 1]) {
            sparkle(ctx, standX + side * standW * (0.3 + since * 0.5), foot - standW * 0.1 - since * s.r * 0.3, s.r * 0.09 * (1 - since / 0.4), '#FFE9B4', since * 5);
          }
        });
      }

      // ---- the egg
      const p = clamp01((age - EGG + 0.24) / 0.24);
      if (p > 0) {
        const x = s.x + s.r * 0.56;
        const size = s.r * 0.98;
        const squash = calm ? 0 : settle(age - EGG) * 0.13;
        underneath(ctx, x, foot, size * 0.4, p);
        ctx.save();
        ctx.translate(x, foot + size * 0.06 - (1 - p * p) * s.r * 0.75);
        ctx.rotate(calm || age < EGG + 0.5 ? 0 : Math.sin(time * 2.4) * 0.02);
        ctx.scale(1 + squash, 1 - squash);
        ctx.globalAlpha = clamp01(p * 3);
        drawSprite(ctx, 'land/road_egg', 0, -size * 0.42, size);
        ctx.restore();
      }
    },
  };
}
