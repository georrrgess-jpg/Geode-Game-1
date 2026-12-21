/** Reusable painted props. All take a centre/base point and a scale (1 = 390px phone). */
import {
  type Ctx, circle, crystal, gem, glow, ink, leaf, oval, paint, poly, rgba, rng, rr, shadow, sparkle, stud, tone,
  vGrad, hGrad, wood,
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

export function toolWrench(ctx: Ctx): void {
  const body = (): void => {
    ctx.beginPath();
    ctx.arc(0, -20, 10, Math.PI * 0.72, Math.PI * 1.33);
    ctx.lineTo(-3, -22);
    ctx.lineTo(3, -22);
    ctx.arc(0, -20, 10, -Math.PI * 0.33, Math.PI * 0.28);
    ctx.lineTo(4, -8);
    ctx.lineTo(3.5, 22);
    ctx.arc(0, 26, 7, -Math.PI * 0.35, Math.PI * 1.35);
    ctx.lineTo(-4, -8);
    ctx.closePath();
  };
  hangShadow(ctx, body);
  body();
  paint(ctx, steel(ctx, -9, 9), 2);
  circle(ctx, 0, 26, 3);
  paint(ctx, '#41394a', 1.5);
}

export function toolSaw(ctx: Ctx, grip: string): void {
  const blade = (): void => {
    ctx.beginPath();
    ctx.moveTo(-9, -12);
    ctx.lineTo(9, -12);
    ctx.lineTo(5, 40);
    for (let i = 0; i < 9; i++) {
      const y = 40 - (i + 1) * 5.6;
      ctx.lineTo(-4 - i * 0.7, y + 2.5);
      ctx.lineTo(-1 - i * 0.75, y);
    }
    ctx.closePath();
  };
  hangShadow(ctx, blade);
  blade();
  paint(ctx, steel(ctx, -9, 9), 1.8);
  rr(ctx, -13, -30, 26, 22, 8);
  paint(ctx, hGrad(ctx, -13, 13, [[0, tone(grip, 0.3)], [1, tone(grip, -0.35)]]), 2.2);
  rr(ctx, -6, -25, 12, 9, 4);
  paint(ctx, '#3b2a2c', 1.5);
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

export function tinCan(ctx: Ctx, w: number, h: number, label: string): void {
  rr(ctx, -w / 2, -h, w, h, 3);
  paint(ctx, hGrad(ctx, -w / 2, w / 2, [[0, '#d8d3cb'], [0.4, '#9a948c'], [1, '#514c48']]), 2);
  rr(ctx, -w / 2 + 1, -h * 0.72, w - 2, h * 0.42, 1);
  ctx.fillStyle = hGrad(ctx, -w / 2, w / 2, [[0, tone(label, 0.2)], [1, tone(label, -0.45)]]);
  ctx.fill();
  oval(ctx, 0, -h, w / 2, 3.5);
  paint(ctx, '#3c3636', 1.8);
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
  for (let i = 0; i < 3; i++) gem(ctx, -w * 0.24 + i * w * 0.24, -19, 5.5, ['#38d6c4', '#ffcf4a', '#e05bd0'][i]!, 1.3);
  ctx.fillStyle = '#e6b64c';
  ctx.fillRect(-w / 2 + 2, -13, w - 4, 2.5);
  stud(ctx, 0, -7, 3, '#a5701f', '#ffe39a', 1.2);
}

export function balanceScale(ctx: Ctx): void {
  poly(ctx, [[-12, 0], [12, 0], [6, -6], [-6, -6]]);
  paint(ctx, '#c99436', 2);
  rr(ctx, -2, -42, 4, 37, 2);
  paint(ctx, '#e6b64c', 1.6);
  ctx.beginPath();
  ctx.moveTo(-20, -37);
  ctx.quadraticCurveTo(0, -45, 20, -41);
  ink(ctx, 4.5);
  ink(ctx, 2, '#ffe39a');
  for (const [x, y] of [[-20, -37], [20, -41]] as const) {
    ctx.beginPath();
    ctx.moveTo(x - 9, y + 18);
    ctx.lineTo(x, y);
    ctx.lineTo(x + 9, y + 18);
    ink(ctx, 1.2, '#f4d482');
    ctx.beginPath();
    ctx.ellipse(x, y + 18, 11, 6, 0, 0, Math.PI);
    ctx.closePath();
    paint(ctx, vGrad(ctx, y + 18, y + 24, [[0, '#ffe39a'], [1, '#a5701f']]), 1.8);
  }
  stud(ctx, 0, -43, 4, '#a5701f', '#ffe39a', 1.4);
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

export function ruler(ctx: Ctx, w: number, h: number): void {
  rr(ctx, -w / 2, -h / 2, w, h, 2);
  paint(ctx, vGrad(ctx, -h / 2, h / 2, [[0, '#ffe8a8'], [0.5, '#d9a441'], [1, '#9c6a1c']]), 1.8);
  ctx.strokeStyle = 'rgba(70,40,5,0.75)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0, x = -w / 2 + 5; x < w / 2 - 4; i++, x += 4.5) {
    ctx.moveTo(x, -h / 2 + 1);
    ctx.lineTo(x, -h / 2 + (i % 4 === 0 ? h * 0.6 : h * 0.35));
  }
  ctx.stroke();
}

export function ropeCoil(ctx: Ctx, r: number): void {
  for (let i = 0; i < 4; i++) {
    oval(ctx, (i % 2) * 3 - 1.5, i * 2.5, r - i * 1.2, r * 1.18 - i * 1.5, (i - 1.5) * 0.09);
    ink(ctx, 7);
    ink(ctx, 4, i % 2 ? '#b8925a' : '#9d7a48');
  }
  ctx.beginPath();
  ctx.moveTo(-r * 0.4, r * 1.1);
  ctx.quadraticCurveTo(-r * 0.6, r * 1.7, -r * 0.2, r * 2);
  ink(ctx, 6.5);
  ink(ctx, 3.5, '#a8834f');
  stud(ctx, 0, -r * 1.14, 4, '#55504c', '#b5b0a8', 1.5);
}

export function cobweb(ctx: Ctx, r: number): void {
  ctx.strokeStyle = 'rgba(235,225,215,0.32)';
  ctx.lineWidth = 0.9;
  const spokes = 5;
  const ang = (i: number): number => (i / (spokes - 1)) * (Math.PI / 2);
  ctx.beginPath();
  for (let i = 0; i < spokes; i++) {
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(ang(i)) * r, Math.sin(ang(i)) * r);
  }
  for (let k = 1; k <= 4; k++) {
    const d = (r * k) / 4.4;
    for (let i = 0; i < spokes - 1; i++) {
      ctx.moveTo(Math.cos(ang(i)) * d, Math.sin(ang(i)) * d);
      const m = (ang(i) + ang(i + 1)) / 2;
      ctx.quadraticCurveTo(
        Math.cos(m) * d * 0.8, Math.sin(m) * d * 0.8, Math.cos(ang(i + 1)) * d, Math.sin(ang(i + 1)) * d,
      );
    }
  }
  ctx.stroke();
}

export function oilCan(ctx: Ctx): void {
  ctx.beginPath();
  ctx.moveTo(8, -18);
  ctx.quadraticCurveTo(20, -30, 30, -34);
  ink(ctx, 6);
  ink(ctx, 3, '#e6b64c');
  poly(ctx, [[-14, 0], [14, 0], [11, -20], [-11, -20]]);
  paint(ctx, hGrad(ctx, -14, 14, [[0, '#ffe39a'], [0.45, '#d9a441'], [1, '#7f551a']]), 2.2);
  oval(ctx, 0, -20, 11, 4);
  paint(ctx, '#c99436', 1.8);
  stud(ctx, 0, -25, 3.5, '#8a5d18', '#ffe39a', 1.4);
}

export function clayMallet(ctx: Ctx): void {
  handle(ctx, -3.5, -12, 7, 14, '#8a5a30');
  rr(ctx, -15, -30, 30, 20, 7);
  paint(ctx, vGrad(ctx, -30, -10, [[0, '#d6a266'], [1, '#7a4a22']]), 2.2);
  ctx.strokeStyle = 'rgba(70,35,10,0.5)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-7, -29);
  ctx.lineTo(-7, -11);
  ctx.moveTo(8, -29);
  ctx.lineTo(8, -11);
  ctx.stroke();
}

/** A shelf plank with brackets underneath, spanning x0..x1 with its top at y. */
export function plank(
  ctx: Ctx, x0: number, x1: number, y: number, s: number, base: string, dark: string, light: string, bracket: string,
): void {
  const h = 10 * s;
  ctx.fillStyle = 'rgba(20,8,16,0.25)';
  rr(ctx, x0 + 5 * s, y + h, x1 - x0, 9 * s, 3);
  ctx.fill();
  for (const bx of [x0 + 12 * s, x1 - 12 * s]) {
    poly(ctx, [[bx - 3 * s, y + h], [bx + 3 * s, y + h], [bx + 3 * s, y + h + 7 * s], [bx - 3 * s, y + h + 19 * s]]);
    paint(ctx, bracket, 2);
  }
  wood(ctx, x0, y, x1 - x0, h, { base, dark, light, seed: Math.round(x0 * 7 + y), knots: 0 });
  rr(ctx, x0, y, x1 - x0, h, 2);
  ink(ctx, 2.4);
  ctx.fillStyle = rgba(light, 0.7);
  ctx.fillRect(x0 + 3, y + 1.6, x1 - x0 - 6, 1.6);
}

/** Cluster of standing crystals on a small rock, base at (0,0). */
export function crystalCluster(ctx: Ctx, colors: string[], h: number, haloRgb: string): void {
  glow(ctx, 0, -h * 0.45, h * 1.1, haloRgb, 0.34);
  crystal(ctx, -h * 0.3, -2, h * 0.24, h * 0.66, -0.42, colors[1 % colors.length]!);
  crystal(ctx, h * 0.3, -2, h * 0.22, h * 0.58, 0.45, colors[2 % colors.length]!);
  crystal(ctx, 0, -3, h * 0.34, h, 0.04, colors[0]!);
  crystal(ctx, h * 0.14, -1, h * 0.17, h * 0.45, 0.16, colors[1 % colors.length]!);
  ctx.beginPath();
  ctx.ellipse(0, 0, h * 0.5, h * 0.18, 0, Math.PI, 0);
  ctx.lineTo(h * 0.46, 2);
  ctx.lineTo(-h * 0.46, 2);
  ctx.closePath();
  paint(ctx, vGrad(ctx, -h * 0.18, 2, [[0, '#8b7d9d'], [1, '#3c3050']]), 2);
  sparkle(ctx, -h * 0.05, -h * 0.82, h * 0.13, '#ffffff');
}

/** Burlap sack sitting on the floor, base at (0,0). */
export function sack(ctx: Ctx, w: number, h: number): void {
  shadow(ctx, 4, 0, w * 0.6, w * 0.14, 0.35);
  ctx.beginPath();
  ctx.moveTo(-w * 0.45, 0);
  ctx.bezierCurveTo(-w * 0.62, -h * 0.55, -w * 0.26, -h * 0.72, -w * 0.18, -h * 0.82);
  ctx.lineTo(-w * 0.26, -h);
  ctx.quadraticCurveTo(0, -h * 0.9, w * 0.24, -h);
  ctx.lineTo(w * 0.17, -h * 0.82);
  ctx.bezierCurveTo(w * 0.3, -h * 0.72, w * 0.62, -h * 0.5, w * 0.45, 0);
  ctx.closePath();
  paint(ctx, hGrad(ctx, -w / 2, w / 2, [[0, '#c7a675'], [0.5, '#9c7b4e'], [1, '#5f4730']]), 2.5);
  ctx.strokeStyle = 'rgba(60,40,20,0.3)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = -3; i <= 3; i++) {
    ctx.moveTo(i * w * 0.1, -h * 0.66);
    ctx.lineTo(i * w * 0.12, -h * 0.08);
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-w * 0.2, -h * 0.82);
  ctx.quadraticCurveTo(0, -h * 0.76, w * 0.19, -h * 0.82);
  ink(ctx, 5);
  ink(ctx, 2.4, '#d8bd87');
}

/** Gold tassel hanging from (0,0). */
export function tassel(ctx: Ctx, len: number): void {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, len * 0.4);
  ink(ctx, 3.5);
  ink(ctx, 1.6, '#f2ca66');
  poly(ctx, [[-3.5, len * 0.45], [3.5, len * 0.45], [6.5, len], [-6.5, len]]);
  paint(ctx, vGrad(ctx, len * 0.45, len, [[0, '#ffe08c'], [1, '#b47b1f']]), 1.6);
  ctx.strokeStyle = 'rgba(100,60,5,0.6)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  for (let i = -2; i <= 2; i++) {
    ctx.moveTo(i, len * 0.55);
    ctx.lineTo(i * 2.2, len - 1);
  }
  ctx.stroke();
  stud(ctx, 0, len * 0.42, 3.8, '#a5701f', '#fff0b4', 1.3);
}

export function framedGem(ctx: Ctx, w: number, h: number, color: string): void {
  rr(ctx, -w / 2 + 4, -h / 2 + 5, w, h, 4);
  ctx.fillStyle = 'rgba(15,6,20,0.3)';
  ctx.fill();
  rr(ctx, -w / 2, -h / 2, w, h, 4);
  paint(ctx, hGrad(ctx, -w / 2, w / 2, [[0, '#fff0ae'], [0.4, '#e6b64c'], [1, '#8f611a']]), 2.4);
  rr(ctx, -w / 2 + 6, -h / 2 + 6, w - 12, h - 12, 2);
  paint(ctx, vGrad(ctx, -h / 2, h / 2, [[0, '#3a1430'], [1, '#160a1c']]), 1.8);
  gem(ctx, 0, 0, Math.min(w, h) * 0.24, color, 1.6);
  sparkle(ctx, w * 0.12, -h * 0.14, 4, '#ffffff');
}
