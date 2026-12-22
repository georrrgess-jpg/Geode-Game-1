/** Reusable painted props. All take a centre/base point and a scale (1 = 390px phone). */
import {
  type Ctx, circle, crystal, ink, leaf, oval, paint, poly, rng, rr, sparkle, stud, tone, vGrad, hGrad,
} from './bgPaint';

/** Run `fn` in a local frame at (x, y), scaled by s and rotated. */
export function at(ctx: Ctx, x: number, y: number, s: number, rot: number, fn: () => void): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(s, s);
  fn();
  ctx.restore();
}

/** Drop shadow offset down-right of a hanging tool (warm key light from upper left). */
function hangShadow(ctx: Ctx, path: () => void): void {
  ctx.save();
  ctx.translate(4, 5);
  path();
  ctx.fillStyle = 'rgba(25,12,20,0.28)';
  ctx.fill();
  ctx.restore();
}

function handle(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  hangShadow(ctx, () => rr(ctx, x, y, w, h, w / 2));
  rr(ctx, x, y, w, h, w / 2);
  paint(ctx, hGrad(ctx, x, x + w, [[0, tone(color, 0.35)], [0.45, color], [1, tone(color, -0.45)]]), 2);
}

const steel = (ctx: Ctx, x0: number, x1: number): CanvasGradient =>
  hGrad(ctx, x0, x1, [[0, '#eef4fa'], [0.45, '#a9b6c4'], [1, '#5d6778']]);

export function toolHammer(ctx: Ctx, grip: string): void {
  handle(ctx, -4, -6, 8, 46, grip);
  const head = (): void => poly(ctx, [[-16, -16], [10, -16], [20, -20], [17, -3], [8, -5], [-16, -4]]);
  hangShadow(ctx, head);
  head();
  paint(ctx, vGrad(ctx, -20, -4, [[0, '#e8eef4'], [1, '#68717f']]), 2.2);
  stud(ctx, 0, -10, 2.2, '#8b6a2e', '#ffe39a', 1);
}

export function toolChisel(ctx: Ctx, grip: string): void {
  poly(ctx, [[-3.5, 0], [3.5, 0], [3.5, 22], [5, 28], [-5, 28], [-3.5, 22]]);
  paint(ctx, steel(ctx, -5, 5), 1.8);
  handle(ctx, -6, -26, 12, 26, grip);
  rr(ctx, -5.5, -3, 11, 5, 2);
  paint(ctx, '#d9a441', 1.5);
}

export function toolPliers(ctx: Ctx, grip: string): void {
  for (const d of [-1, 1]) {
    ctx.save();
    ctx.scale(d, 1);
    poly(ctx, [[1, -20], [5, -14], [5, -2], [-3, 4], [-4, -4], [1, -6]]);
    paint(ctx, steel(ctx, -4, 5), 1.8);
    ctx.beginPath();
    ctx.moveTo(-3, 3);
    ctx.quadraticCurveTo(-12, 14, -9, 28);
    ink(ctx, 7.5);
    ink(ctx, 4, grip);
    ctx.restore();
  }
  stud(ctx, 0, -2, 2.5, '#8a8f99', '#eef4fa', 1.2);
}

export function jar(ctx: Ctx, w: number, h: number): void {
  // Nails inside.
  const rand = rng(9);
  for (let i = 0; i < 9; i++) {
    const x = -w * 0.3 + rand() * w * 0.6;
    ctx.beginPath();
    ctx.moveTo(x, -4);
    ctx.lineTo(x + (rand() - 0.5) * 10, -h * (0.45 + rand() * 0.35));
    ink(ctx, 2.6, '#7d7872');
  }
  rr(ctx, -w / 2, -h, w, h, 7);
  paint(ctx, 'rgba(170,215,215,0.28)', 2);
  rr(ctx, -w / 2 - 2, -h - 7, w + 4, 8, 3);
  paint(ctx, '#8a8580', 2);
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 5, -h + 8);
  ctx.lineTo(-w / 2 + 5, -8);
  ink(ctx, 3, 'rgba(255,255,255,0.55)');
}

export function pot(ctx: Ctx, w: number, h: number, color: string): void {
  poly(ctx, [[-w / 2, -h], [w / 2, -h], [w * 0.34, 0], [-w * 0.34, 0]]);
  paint(ctx, hGrad(ctx, -w / 2, w / 2, [[0, tone(color, 0.3)], [0.45, color], [1, tone(color, -0.45)]]), 2.2);
  rr(ctx, -w / 2 - 3, -h - 4, w + 6, h * 0.24, 3);
  paint(ctx, hGrad(ctx, -w / 2, w / 2, [[0, tone(color, 0.4)], [1, tone(color, -0.35)]]), 2);
}

export function plant(ctx: Ctx, potW: number, potH: number, potColor: string, seed: number, flower?: string): void {
  const rand = rng(seed);
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + (i - 4) * 0.34 + (rand() - 0.5) * 0.25;
    const len = potW * (0.7 + rand() * 0.55);
    leaf(ctx, (i - 4) * 1.4, -potH - 2, len, a, i % 2 ? '#3f9a54' : '#66bd5c', 1.6);
  }
  if (flower) {
    for (let i = 0; i < 4; i++) {
      const fx = (rand() - 0.5) * potW * 1.3;
      const fy = -potH - potW * (0.3 + rand() * 0.6);
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        circle(ctx, fx + Math.cos(a) * 3.2, fy + Math.sin(a) * 3.2, 2.8);
        paint(ctx, flower, 1);
      }
      circle(ctx, fx, fy, 2.2);
      paint(ctx, '#ffd84a', 1);
    }
  }
  pot(ctx, potW, potH, potColor);
}

export function book(ctx: Ctx, x: number, w: number, h: number, color: string): void {
  rr(ctx, x, -h, w, h, 2.5);
  paint(ctx, hGrad(ctx, x, x + w, [[0, tone(color, 0.28)], [0.5, color], [1, tone(color, -0.35)]]), 2);
  ctx.fillStyle = 'rgba(255,232,160,0.85)';
  ctx.fillRect(x + 1.5, -h + 5, w - 3, 2.2);
  ctx.fillRect(x + 1.5, -9, w - 3, 2.2);
}

export function glassDome(ctx: Ctx, w: number, h: number, gemColor: string): void {
  rr(ctx, -w / 2 - 3, -7, w + 6, 7, 2);
  paint(ctx, vGrad(ctx, -7, 0, [[0, '#ffe39a'], [1, '#a5701f']]), 2);
  crystal(ctx, -5, -7, 8, h * 0.45, -0.25, tone(gemColor, -0.1));
  crystal(ctx, 4, -7, 11, h * 0.64, 0.12, gemColor);
  ctx.beginPath();
  ctx.moveTo(-w / 2, -7);
  ctx.lineTo(-w / 2, -h + w / 2);
  ctx.arc(0, -h + w / 2, w / 2, Math.PI, 0);
  ctx.lineTo(w / 2, -7);
  ctx.closePath();
  paint(ctx, 'rgba(190,235,255,0.14)', 2);
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 5, -12);
  ctx.lineTo(-w / 2 + 5, -h + w * 0.48);
  ctx.quadraticCurveTo(-w / 2 + 6, -h + 7, -3, -h + 4.5);
  ink(ctx, 2.6, 'rgba(255,255,255,0.6)');
  stud(ctx, 0, -h - 2, 3.5, '#a5701f', '#ffe39a', 1.4);
  sparkle(ctx, 7, -h * 0.66, 5, '#ffffff');
}

export function jewelBox(ctx: Ctx, w: number): void {
  rr(ctx, -w / 2, -18, w, 18, 3);
  paint(ctx, vGrad(ctx, -18, 0, [[0, '#8e1f3b'], [1, '#4a0c1f']]), 2.2);
  poly(ctx, [[-w / 2, -18], [-w / 2 + 3, -34], [w / 2 + 3, -34], [w / 2, -18]]);
  paint(ctx, '#2b0712', 2);
  for (let i = 0; i < 3; i++) at(ctx, -w * 0.24 + i * w * 0.24, -19, 1, 0, () => jewel(ctx, 5, ['#38d6c4', '#ffcf4a', '#e05bd0'][i]!));
  ctx.fillStyle = '#e6b64c';
  ctx.fillRect(-w / 2 + 2, -13, w - 4, 2.5);
  stud(ctx, 0, -7, 3, '#a5701f', '#ffe39a', 1.2);
}

export function loupe(ctx: Ctx): void {
  ctx.beginPath();
  ctx.moveTo(8, 5);
  ctx.lineTo(24, 15);
  ink(ctx, 8.5);
  ink(ctx, 5, '#6b3420');
  circle(ctx, 0, 0, 11);
  paint(ctx, 'rgba(190,235,255,0.4)', 0);
  ink(ctx, 6.5);
  ink(ctx, 3.5, '#e6b64c');
  ctx.beginPath();
  ctx.arc(0, 0, 6, Math.PI * 1.05, Math.PI * 1.5);
  ink(ctx, 2, '#ffffff');
}

/** A faceted gem seen front-on, centred on (0, 0). */
export function jewel(ctx: Ctx, r: number, color: string): void {
  poly(ctx, [[-r, -r * 0.25], [-r * 0.5, -r * 0.8], [r * 0.5, -r * 0.8], [r, -r * 0.25], [0, r]]);
  paint(ctx, color, 1.5);
  poly(ctx, [[-r * 0.5, -r * 0.8], [r * 0.5, -r * 0.8], [r * 0.42, -r * 0.25], [-r * 0.42, -r * 0.25]]);
  ctx.fillStyle = tone(color, 0.55);
  ctx.fill();
  poly(ctx, [[-r * 0.42, -r * 0.25], [0, r * 0.9], [-r * 0.95, -r * 0.24]]);
  ctx.fillStyle = tone(color, 0.3);
  ctx.fill();
}

/** A raw, unopened stone. */
export function rock(ctx: Ctx, w: number, h: number, color: string): void {
  poly(ctx, [[-w / 2, 0], [-w * 0.46, -h * 0.55], [-w * 0.14, -h], [w * 0.26, -h * 0.86], [w / 2, -h * 0.36], [w * 0.4, 0]]);
  paint(ctx, color, 2.2);
  poly(ctx, [[-w * 0.4, -h * 0.52], [-w * 0.14, -h * 0.9], [w * 0.22, -h * 0.78], [-w * 0.04, -h * 0.55]]);
  ctx.fillStyle = tone(color, 0.3);
  ctx.fill();
  poly(ctx, [[w * 0.1, -h * 0.4], [w * 0.46, -h * 0.34], [w * 0.36, -2], [w * 0.04, -2]]);
  ctx.fillStyle = 'rgba(20,10,24,0.28)';
  ctx.fill();
}

/** Wax candle; the flame is drawn live, its wick tip is at y = -h - 4. */
export function candle(ctx: Ctx, x: number, h: number, w = 7): void {
  rr(ctx, x - w / 2, -h, w, h, 2);
  paint(ctx, hGrad(ctx, x - w / 2, x + w / 2, [[0, '#fff6dc'], [0.55, '#f0dcae'], [1, '#b89a68']]), 1.6);
  oval(ctx, x - w * 0.18, -h + 3, w * 0.16, 4);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x, -h);
  ctx.lineTo(x, -h - 4);
  ink(ctx, 1.4);
}

export function mallet(ctx: Ctx): void {
  handle(ctx, -3.5, -12, 7, 14, '#8a5a30');
  rr(ctx, -15, -29, 30, 19, 6);
  paint(ctx, vGrad(ctx, -29, -10, [[0, '#dcaa6e'], [1, '#7a4a22']]), 2.2);
  for (const x of [-8, 8]) {
    rr(ctx, x - 2.2, -30, 4.4, 21, 2);
    paint(ctx, '#2f8f86', 1.6);
  }
}

/** Gold watering can with a long spout. */
export function wateringCan(ctx: Ctx): void {
  ctx.beginPath();
  ctx.moveTo(8, -8);
  ctx.quadraticCurveTo(18, -14, 23, -27);
  ink(ctx, 6.5);
  ink(ctx, 3.4, '#e6b64c');
  oval(ctx, 23.5, -28, 5, 3, -0.6);
  paint(ctx, '#f7d98a', 1.6);
  ctx.beginPath();
  ctx.arc(-9, -15, 10, Math.PI * 0.45, Math.PI * 1.6);
  ink(ctx, 5.5);
  ink(ctx, 2.6, '#c99436');
  rr(ctx, -11, -23, 22, 23, 6);
  paint(ctx, hGrad(ctx, -11, 11, [[0, '#ffe9a6'], [0.4, '#dcab45'], [1, '#86591a']]), 2.2);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(-7, -19, 2.6, 15);
}
