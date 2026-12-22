/** The shelf above the geode: three deliberate objects per era (static layer). */
import {
  type Ctx, type Geo, ao, circle, crystal, ink, leaf, metal, oval, paint, poly, rng, rr, shadow, slab, sparkle, stud,
  tone, vGrad, wood,
} from './bgPaint';
import {
  at, book, candle, glassDome, jar, jewelBox, mallet, plant, rock, toolHammer, toolPliers, wateringCan,
} from './bgProps';
import { ERA_PALETTES } from './palettes';

/** X of the three places on the shelf. */
export function slots(g: Geo): [number, number, number] {
  const { x0, x1 } = g.shelf;
  const w = x1 - x0;
  return [x0 + w * 0.17, x0 + w * 0.5, x0 + w * 0.83];
}

/** Scale of the shelf objects: they shrink rather than crowd a narrow shelf. */
export const itemScale = (g: Geo): number => Math.min(g.s, (g.shelf.x1 - g.shelf.x0) / 112);

/** Wick tips of the candles that burn on this era's shelf. */
export function flames(g: Geo, era: number): Array<[number, number, number]> {
  const [, mid] = slots(g);
  const y = g.shelf.y;
  const k = itemScale(g);
  if (era === 0) return [[mid, y - 29 * k, k]];
  if (era === 3) return [[mid - 13 * k, y - 37 * k, k * 0.8], [mid, y - 46 * k, k * 0.85], [mid + 13 * k, y - 37 * k, k * 0.8]];
  return [];
}

/** Centre of the dial of the brass clock. */
export function clockCentre(g: Geo): { x: number; y: number; k: number } {
  const k = itemScale(g);
  return { x: slots(g)[1], y: g.shelf.y - 30 * k, k };
}

function plank(ctx: Ctx, g: Geo, era: number): void {
  const s = g.s;
  const { x0, x1, y } = g.shelf;
  const w = x1 - x0;
  const h = 11 * s;
  const [base, dark, light] = ERA_PALETTES[era]!.frame;
  const [t, hi] = ERA_PALETTES[era]!.trim;
  // Shadow thrown down and right onto the wall.
  ctx.fillStyle = 'rgba(12,5,16,0.3)';
  rr(ctx, x0 + 7 * s, y + 5 * s, w, h + 7 * s, 5);
  ctx.fill();
  ao(ctx, x0 + 4 * s, y + h, w - 2 * s, 18 * s, 'top', 0.3);
  if (era > 0) {
    for (const bx of [x0 + 13 * s, x1 - 13 * s]) {
      ctx.beginPath();
      ctx.moveTo(bx - 3 * s, y + h);
      ctx.lineTo(bx + 4 * s, y + h);
      ctx.quadraticCurveTo(bx + 3 * s, y + h + 15 * s, bx - 3 * s, y + h + 20 * s);
      ctx.closePath();
      paint(ctx, era === 1 ? '#5b3114' : metal(ctx, bx - 4 * s, bx + 5 * s, t, hi), 2);
    }
  }
  if (era === 2 || era === 5) {
    slab(ctx, x0, y, w, h, 3, t, 2.4);
    ctx.fillStyle = metal(ctx, x0, x1, t, hi);
    ctx.fillRect(x0 + 2, y + 2, w - 4, h * 0.34);
  } else if (era === 4) {
    slab(ctx, x0, y, w, h, 3, '#f1ead6', 2.4);
  } else {
    wood(ctx, x0, y, w, h, { base: tone(base, 0.08), dark, light, seed: 160 + era, grain: 0.8 });
    rr(ctx, x0, y, w, h, 3);
    ink(ctx, 2.4);
    ctx.fillStyle = 'rgba(255,235,200,0.4)';
    ctx.fillRect(x0 + 3, y + 1.6, w - 6, 1.5);
  }
  if (era === 3 || era === 4) {
    ctx.fillStyle = metal(ctx, x0, x1, t, hi);
    ctx.fillRect(x0 + 2, y + h * 0.58, w - 4, 2.2 * s);
  }
}

function contact(ctx: Ctx, x: number, y: number, rx: number): void {
  shadow(ctx, x + 3, y, rx, rx * 0.22, 0.4);
}

function crateShelf(ctx: Ctx, g: Geo): void {
  const k = itemScale(g);
  const [a, b, c] = slots(g);
  const { x0, x1, y } = g.shelf;
  // Hung from two ropes off the beam.
  for (const x of [x0 + 7 * g.s, x1 - 7 * g.s]) {
    ctx.beginPath();
    ctx.moveTo(x, g.top - 6);
    ctx.lineTo(x, y + 2);
    ink(ctx, 4.4 * g.s);
    ink(ctx, 2.2 * g.s, '#a9854f');
  }
  plank(ctx, g, 0);
  for (const x of [x0 + 7 * g.s, x1 - 7 * g.s]) stud(ctx, x, y + 5.5 * g.s, 3.2 * g.s, '#8a6a3c', '#d8b57a', 1.4);
  contact(ctx, a, y, 17 * k);
  at(ctx, a, y, k, 0, () => jar(ctx, 27, 33));
  contact(ctx, b, y, 15 * k);
  at(ctx, b, y, k, 0, () => {
    oval(ctx, 0, -4, 14, 4.5);
    paint(ctx, '#8d8a86', 1.8);
    candle(ctx, 0, 24, 10);
  });
  contact(ctx, c, y, 17 * k);
  at(ctx, c, y, k, 0, () => rock(ctx, 30, 23, '#7d716c'));
}

function oakShelf(ctx: Ctx, g: Geo): void {
  const k = itemScale(g);
  const [a, b, c] = slots(g);
  const y = g.shelf.y;
  plank(ctx, g, 1);
  contact(ctx, a, y, 17 * k);
  at(ctx, a, y, k, 0, () => {
    book(ctx, -15, 9, 34, '#a8433a');
    book(ctx, -5, 8, 29, '#2f8f86');
    book(ctx, 4, 10, 37, '#3e5f96');
  });
  contact(ctx, b, y, 14 * k);
  at(ctx, b, y, k, 0, () => plant(ctx, 18, 18, '#c8673f', 7));
  contact(ctx, c, y, 16 * k);
  at(ctx, c, y, k, 0.05, () => mallet(ctx));
}

/** Pegboard backing with two neatly hung tools and a mantel clock. */
function brassShelf(ctx: Ctx, g: Geo): void {
  const s = g.s;
  const k = itemScale(g);
  const [a, , c] = slots(g);
  const { x0, x1, y } = g.shelf;
  const bx = x0 - 9 * s;
  const bw = x1 - x0 + 18 * s;
  const by = y - 60 * s;
  const bh = 92 * s;
  ctx.fillStyle = 'rgba(6,12,10,0.34)';
  rr(ctx, bx + 6 * s, by + 8 * s, bw, bh, 8 * s);
  ctx.fill();
  slab(ctx, bx, by, bw, bh, 8 * s, '#8a5a32', 2.6);
  const inX = bx + 6 * s;
  const inY = by + 6 * s;
  const inW = bw - 12 * s;
  const inH = bh - 12 * s;
  rr(ctx, inX, inY, inW, inH, 4 * s);
  paint(ctx, vGrad(ctx, inY, inY + inH, [[0, '#c99658'], [1, '#a9733b']]), 1.8);
  const step = 14 * s;
  for (let py = inY + step * 0.7; py < inY + inH - 3; py += step) {
    for (let px = inX + step * 0.7; px < inX + inW - 3; px += step) {
      circle(ctx, px, py + 1, 1.8 * s);
      ctx.fillStyle = 'rgba(255,230,180,0.5)';
      ctx.fill();
      circle(ctx, px, py, 1.7 * s);
      ctx.fillStyle = '#5a3820';
      ctx.fill();
    }
  }
  for (const x of [bx + 6 * s, bx + bw - 6 * s]) stud(ctx, x, by + 6 * s, 3.2 * s, '#8a5d18', '#ffe39a', 1.3);
  plank(ctx, g, 2);
  for (const x of [a, c]) stud(ctx, x, y - 46 * k, 2.8 * s, '#8a5d18', '#ffe39a', 1.2);
  at(ctx, a, y - 28 * k, k * 0.82, 0.06, () => toolHammer(ctx, '#c24a35'));
  at(ctx, c, y - 27 * k, k * 0.82, -0.05, () => toolPliers(ctx, '#2f7d8a'));
  const ck = clockCentre(g);
  contact(ctx, ck.x, y, 18 * k);
  at(ctx, ck.x, y, k, 0, () => {
    ctx.beginPath();
    ctx.moveTo(-18, 0);
    ctx.lineTo(-18, -30);
    ctx.arc(0, -30, 18, Math.PI, 0);
    ctx.lineTo(18, 0);
    ctx.closePath();
    paint(ctx, vGrad(ctx, -48, 0, [[0, '#8a522c'], [1, '#4a2610']]), 2.4);
    slab(ctx, -21, -6, 42, 6, 2, '#d6a23c', 1.8);
    circle(ctx, 0, -30, 13);
    paint(ctx, metal(ctx, -13, 13, '#d6a23c', '#ffe69c'), 2);
    circle(ctx, 0, -30, 10);
    paint(ctx, '#fff6dd', 1.4);
    ctx.fillStyle = '#4a2610';
    for (let i = 0; i < 12; i++) {
      const an = (i / 12) * Math.PI * 2;
      circle(ctx, Math.cos(an) * 7.8, -30 + Math.sin(an) * 7.8, i % 3 ? 0.6 : 1.1);
      ctx.fill();
    }
    stud(ctx, 0, -50, 3, '#a5701f', '#ffe39a', 1.4);
  });
}

function velvetShelf(ctx: Ctx, g: Geo): void {
  const k = itemScale(g);
  const [a, b, c] = slots(g);
  const y = g.shelf.y;
  plank(ctx, g, 3);
  contact(ctx, a, y, 16 * k);
  at(ctx, a, y, k, 0, () => glassDome(ctx, 28, 42, '#ff5fa8'));
  contact(ctx, b, y, 18 * k);
  at(ctx, b, y, k, 0, () => {
    // Three-branch candelabrum.
    poly(ctx, [[-10, 0], [10, 0], [4, -6], [-4, -6]]);
    paint(ctx, '#c99436', 1.8);
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(0, -24);
    ctx.moveTo(-13, -22);
    ctx.quadraticCurveTo(-12, -11, 0, -12);
    ctx.quadraticCurveTo(12, -11, 13, -22);
    ink(ctx, 5);
    ink(ctx, 2.6, '#f2ca66');
    for (const [x, ty] of [[-13, -23], [0, -32], [13, -23]] as const) {
      oval(ctx, x, ty, 5.5, 2);
      paint(ctx, '#f2ca66', 1.4);
      ctx.save();
      ctx.translate(0, ty);
      candle(ctx, x, 10, 5);
      ctx.restore();
    }
  });
  contact(ctx, c, y, 17 * k);
  at(ctx, c, y, k, 0, () => jewelBox(ctx, 28));
}

function gardenShelf(ctx: Ctx, g: Geo): void {
  const s = g.s;
  const k = itemScale(g);
  const [a, b, c] = slots(g);
  const { x1, y } = g.shelf;
  plank(ctx, g, 4);
  contact(ctx, a, y, 15 * k);
  at(ctx, a, y, k, 0, () => plant(ctx, 20, 19, '#c8673f', 14, '#ff8fb0'));
  contact(ctx, b, y, 15 * k);
  at(ctx, b, y, k, 0, () => glassDome(ctx, 26, 40, '#58d68a'));
  contact(ctx, c, y, 14 * k);
  at(ctx, c - 3 * k, y, k * 0.94, 0, () => wateringCan(ctx));
  // A trailing stem off the end of the shelf.
  ctx.beginPath();
  ctx.moveTo(x1 - 6 * s, y + 8 * s);
  ctx.bezierCurveTo(x1 + 7 * s, y + 22 * s, x1 - 12 * s, y + 34 * s, x1, y + 52 * s);
  ink(ctx, 2.4, '#2f6e43');
  for (let i = 0; i < 6; i++) {
    leaf(ctx, x1 - 2 * s + Math.sin(i * 1.4) * 5 * s, y + 16 * s + i * 7 * s, 11 * s, i % 2 ? 0.55 : 2.6,
      i % 3 ? '#4fa85a' : '#79c86a', 1.3);
  }
}

/** Gold cups under the floating crystals (the crystals themselves move, so they are drawn live). */
function hallShelf(ctx: Ctx, g: Geo): void {
  const k = itemScale(g);
  const y = g.shelf.y;
  plank(ctx, g, 5);
  for (const [i, x] of slots(g).entries()) {
    at(ctx, x, y, k, 0, () => {
      poly(ctx, [[-13, -9], [13, -9], [6, -3], [9, 0], [-9, 0], [-6, -3]]);
      paint(ctx, metal(ctx, -13, 13, '#d9a53f', '#fff0ae'), 1.8);
      oval(ctx, 0, -9, 13, 3.2);
      paint(ctx, ['#5fd8ff', '#ff8fd0', '#ffd45a'][i]!, 1.6);
    });
  }
  const rand = rng(52);
  const { x0, x1 } = g.shelf;
  for (let i = 0; i < 4; i++) {
    const x = x0 + (x1 - x0) * (0.17 + i * 0.22);
    poly(ctx, [[x, y + 2], [x + 3 * g.s, y + 5.5 * g.s], [x, y + 9 * g.s], [x - 3 * g.s, y + 5.5 * g.s]]);
    paint(ctx, i % 2 ? '#c86bff' : '#4fb6ff', 1);
    if (rand() < 0.5) sparkle(ctx, x - 1, y + 3 * g.s, 3 * g.s, '#ffffff');
  }
}

/** One floating shelf crystal, base at (0, 0): used by the hall's live layer. */
export function shelfCrystal(ctx: Ctx, i: number): void {
  const color = ['#5fd8ff', '#ff8fd0', '#ffd45a'][i % 3]!;
  const h = i === 1 ? 34 : 27;
  crystal(ctx, -6, -3, 7, h * 0.55, -0.45, tone(color, -0.1));
  crystal(ctx, 6, -3, 7, h * 0.5, 0.45, tone(color, -0.1));
  crystal(ctx, 0, 0, 12, h, 0.03, color);
  sparkle(ctx, -2, -h * 0.76, 4.5, '#ffffff');
}

export const SHELF = [crateShelf, oakShelf, brassShelf, velvetShelf, gardenShelf, hallShelf];
