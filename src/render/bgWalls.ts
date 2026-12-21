/** Era walls, ceiling and windows (static layer). */
import { INK } from '../shared/theme';
import {
  type Ctx, type Geo, type Rect, circle, crystal, glow, hGrad, ink, leaf, oval, paint, poly, rgba, rng, rr,
  sparkle, stud, tone, vGrad, wood,
} from './bgPaint';
import { plant } from './bgProps';
import { ERA_PALETTES } from './palettes';

// ---------------------------------------------------------------- walls

function crateWall(ctx: Ctx, g: Geo): void {
  const p = ERA_PALETTES[0]!;
  const rand = rng(11);
  ctx.fillStyle = '#160d10';
  ctx.fillRect(0, 0, g.W, g.backY);
  const bw = 46 * g.s;
  for (let x = -rand() * bw, i = 0; x < g.W; i++) {
    const w = bw * (0.82 + rand() * 0.42);
    const off = (rand() - 0.5) * 0.24;
    const base = tone(p.wall[0], off);
    wood(ctx, x + 1.5, 0, w - 3, g.backY, {
      base, dark: '#24140f', light: '#b08a66', seed: 100 + i, vertical: true, knots: 2,
    });
    ctx.fillStyle = 'rgba(255,215,170,0.13)';
    ctx.fillRect(x + 2, 0, 1.6, g.backY);
    ctx.fillStyle = 'rgba(12,6,10,0.4)';
    ctx.fillRect(x + w - 4.5, 0, 3, g.backY);
    for (const ny of [g.top + 28 * g.s, g.backY - 34 * g.s]) {
      stud(ctx, x + w / 2 + (rand() - 0.5) * 8, ny + (rand() - 0.5) * 8, 2.6 * g.s, '#4c4642', '#a49c92', 1.2);
    }
    // Splinter cracks.
    if (rand() < 0.5) {
      const cx = x + w * (0.25 + rand() * 0.5);
      const cy = g.top + rand() * (g.backY - g.top);
      poly(ctx, [[cx, cy], [cx + 3, cy + 16 * g.s], [cx - 1, cy + 34 * g.s], [cx + 1, cy + 15 * g.s]]);
      paint(ctx, '#1c0f0d', 1);
    }
    x += w;
  }
}

function plasterWall(ctx: Ctx, g: Geo): void {
  const p = ERA_PALETTES[1]!;
  ctx.fillStyle = vGrad(ctx, 0, g.backY, [[0, p.wall[2]], [1, p.wall[1]]]);
  ctx.fillRect(0, 0, g.W, g.backY);
  const rand = rng(21);
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = rgba(rand() < 0.5 ? '#fff1cf' : '#9c6c3c', 0.05 + rand() * 0.08);
    oval(ctx, rand() * g.W, rand() * g.backY, 10 + rand() * 46, 5 + rand() * 18, rand() - 0.5);
    ctx.fill();
  }
  // Oak wainscot.
  const wy = g.backY - 62 * g.s;
  wood(ctx, 0, wy, g.W, g.backY - wy, { base: '#a96c35', dark: '#5d3416', light: '#dc9f5e', seed: 31, knots: 2 });
  ctx.strokeStyle = 'rgba(60,28,12,0.65)';
  ctx.lineWidth = 2;
  for (let x = 14 * g.s; x < g.W; x += 36 * g.s) {
    ctx.beginPath();
    ctx.moveTo(x, wy + 6);
    ctx.lineTo(x, g.backY);
    ctx.stroke();
  }
  wood(ctx, 0, wy - 9 * g.s, g.W, 11 * g.s, { base: '#c2823f', dark: '#6d3d18', light: '#f0b974', seed: 32 });
  rr(ctx, -5, wy - 9 * g.s, g.W + 10, 11 * g.s, 2);
  ink(ctx, 2.2);
}

function pegboardWall(ctx: Ctx, g: Geo): void {
  const p = ERA_PALETTES[2]!;
  ctx.fillStyle = vGrad(ctx, 0, g.backY, [[0, p.wall[1]], [0.45, p.wall[0]], [1, p.wall[1]]]);
  ctx.fillRect(0, 0, g.W, g.backY);
  for (let x = 0; x < g.W; x += 26 * g.s) {
    ctx.fillStyle = 'rgba(210,240,215,0.07)';
    ctx.fillRect(x, 0, 12 * g.s, g.backY);
  }
  // Framed pegboard panel behind the whole working area.
  const x0 = g.win.x + g.win.w + 7 * g.s;
  const y0 = g.shelf.y - 66 * g.s;
  const w = g.W - x0 + 14;
  const h = g.backY - 16 * g.s - y0;
  const board = (bx: number, by: number, bw: number, bh: number): void => {
    ctx.fillStyle = 'rgba(8,14,10,0.3)';
    rr(ctx, bx + 6, by + 7, bw, bh, 8);
    ctx.fill();
    wood(ctx, bx, by, bw, bh, { base: '#8a5a32', dark: '#43260f', light: '#c58c52', seed: 41, knots: 1 });
    rr(ctx, bx, by, bw, bh, 8);
    ink(ctx, 3);
    const inX = bx + 7 * g.s;
    const inY = by + 7 * g.s;
    const inW = bw - 14 * g.s;
    const inH = bh - 14 * g.s;
    rr(ctx, inX, inY, inW, inH, 4);
    paint(ctx, vGrad(ctx, inY, inY + inH, [[0, '#d8a96b'], [1, '#b37f45']]), 2);
    const step = 13 * g.s;
    for (let y = inY + step * 0.7; y < inY + inH - 3; y += step) {
      for (let x = inX + step * 0.7; x < inX + inW - 3; x += step) {
        circle(ctx, x, y + 0.9, 2.1 * g.s);
        ctx.fillStyle = 'rgba(255,230,180,0.6)';
        ctx.fill();
        circle(ctx, x, y, 2 * g.s);
        ctx.fillStyle = '#4c2e18';
        ctx.fill();
      }
    }
    for (const sx of [bx + 7 * g.s, bx + bw - 7 * g.s]) {
      for (const sy of [by + 7 * g.s, by + bh - 7 * g.s]) stud(ctx, sx, sy, 3.4 * g.s, '#8a5d18', '#ffe39a', 1.3);
    }
  };
  board(x0, y0, w, h);
  // A smaller board on the left, below the window.
  const ly = g.win.y + g.win.h + 28 * g.s;
  if (g.backY - ly > 46 * g.s) board(-14, ly, g.cx - g.r * 0.45 + 14, g.backY - ly - 12 * g.s);
}

function damaskWall(ctx: Ctx, g: Geo): void {
  const p = ERA_PALETTES[3]!;
  ctx.fillStyle = vGrad(ctx, 0, g.backY, [[0, p.wall[1]], [0.55, p.wall[0]], [1, p.wall[1]]]);
  ctx.fillRect(0, 0, g.W, g.backY);
  const stepX = 46 * g.s;
  const stepY = 58 * g.s;
  for (let row = 0, y = 0; y < g.backY + stepY; row++, y += stepY / 2) {
    for (let x = (row % 2) * stepX * 0.5; x < g.W + stepX; x += stepX) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(g.s, g.s);
      ctx.fillStyle = 'rgba(120,220,215,0.13)';
      ctx.beginPath();
      ctx.moveTo(0, -17);
      ctx.bezierCurveTo(5, -9, 14, -7, 8, 1);
      ctx.bezierCurveTo(14, 5, 5, 8, 0, 16);
      ctx.bezierCurveTo(-5, 8, -14, 5, -8, 1);
      ctx.bezierCurveTo(-14, -7, -5, -9, 0, -17);
      ctx.fill();
      circle(ctx, 0, -1, 2.6);
      ctx.fillStyle = 'rgba(240,200,110,0.4)';
      ctx.fill();
      ctx.restore();
    }
  }
  // Gold-trimmed mahogany dado.
  const wy = g.backY - 60 * g.s;
  wood(ctx, 0, wy, g.W, g.backY - wy, { base: '#4c1c1c', dark: '#21090b', light: '#8a3c31', seed: 51, knots: 1 });
  const pw = 74 * g.s;
  for (let x = 8 * g.s; x < g.W; x += pw) {
    rr(ctx, x, wy + 12 * g.s, pw - 14 * g.s, g.backY - wy - 22 * g.s, 5);
    ink(ctx, 3.4);
    ink(ctx, 1.6, '#c99436');
  }
  ctx.fillStyle = hGrad(ctx, 0, g.W, [[0, '#a5701f'], [0.3, '#ffe08c'], [0.6, '#c99436'], [1, '#8f611a']]);
  ctx.fillRect(0, wy - 5 * g.s, g.W, 8 * g.s);
  rr(ctx, -5, wy - 5 * g.s, g.W + 10, 8 * g.s, 1);
  ink(ctx, 2);
}

function archPath(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  const rx = w / 2;
  const ry = Math.min(w / 2, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + ry);
  ctx.ellipse(x + rx, y + ry, rx, ry, 0, Math.PI, Math.PI * 2);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
}

function conservatoryWall(ctx: Ctx, g: Geo): void {
  const p = ERA_PALETTES[4]!;
  ctx.fillStyle = vGrad(ctx, 0, g.backY, [[0, '#7fc6e8'], [0.5, '#c4ecee'], [1, '#fdf1c6']]);
  ctx.fillRect(0, 0, g.W, g.backY);
  const rand = rng(61);
  // Clouds.
  for (let i = 0; i < 7; i++) {
    const cx = rand() * g.W;
    const cy = g.top + rand() * (g.backY - g.top) * 0.45;
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    for (let k = 0; k < 4; k++) {
      oval(ctx, cx + (k - 1.5) * 15 * g.s, cy + (k % 2) * 4, (15 + rand() * 9) * g.s, (9 + rand() * 6) * g.s);
      ctx.fill();
    }
  }
  // Layered garden foliage outside.
  const layers: Array<[number, string, number]> = [
    [g.backY - 118 * g.s, '#8fc6a2', 24], [g.backY - 78 * g.s, '#5aa878', 21], [g.backY - 36 * g.s, '#35805a', 18],
  ];
  for (const [y, color, rad] of layers) {
    ctx.fillStyle = color;
    for (let x = -10; x < g.W + 20; x += rad * g.s * 0.95) {
      circle(ctx, x, y + (rand() - 0.5) * 24 * g.s, rad * g.s * (0.75 + rand() * 0.6));
      ctx.fill();
    }
    ctx.fillRect(0, y + 6 * g.s, g.W, g.backY - y);
    for (let i = 0; i < 40; i++) {
      leaf(ctx, rand() * g.W, y + rand() * 30 * g.s - 8 * g.s, (7 + rand() * 9) * g.s, rand() * 6.28,
        rgba(rand() < 0.5 ? '#c8ec9a' : '#2a6a4a', 0.55), 0);
    }
  }
  // Iron-and-glass skylight frame: one great arch plus ribs.
  const top = g.top - 8 * g.s;
  const bar = (path: () => void, w: number): void => {
    path();
    ink(ctx, w + 3.5);
    path();
    ink(ctx, w, p.frame[0]);
    path();
    ink(ctx, Math.max(1, w * 0.3), p.frame[1]);
  };
  const columns = [-4, g.W * 0.25, g.W * 0.5, g.W * 0.75, g.W + 4];
  const spring = top + g.W * 0.3;
  for (const x of columns) {
    bar(() => { ctx.beginPath(); ctx.moveTo(x, spring); ctx.lineTo(x, g.backY); }, 5 * g.s);
  }
  bar(() => { ctx.beginPath(); ctx.ellipse(g.cx, spring, g.W * 0.56, g.W * 0.3, 0, Math.PI, 0); }, 7 * g.s);
  bar(() => { ctx.beginPath(); ctx.ellipse(g.cx, spring, g.W * 0.3, g.W * 0.16, 0, Math.PI, 0); }, 4 * g.s);
  for (let i = 1; i < 8; i++) {
    const a = Math.PI + (i / 8) * Math.PI;
    bar(() => {
      ctx.beginPath();
      ctx.moveTo(g.cx + Math.cos(a) * g.W * 0.3, spring + Math.sin(a) * g.W * 0.16);
      ctx.lineTo(g.cx + Math.cos(a) * g.W * 0.56, spring + Math.sin(a) * g.W * 0.3);
    }, 3 * g.s);
  }
  for (const y of [spring, g.backY - 96 * g.s]) {
    bar(() => { ctx.beginPath(); ctx.moveTo(-5, y); ctx.lineTo(g.W + 5, y); }, 5 * g.s);
  }
  // Glass glints.
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    const x = rand() * g.W;
    const y = spring + rand() * (g.backY - spring - 80 * g.s);
    ctx.lineWidth = 1.5 + rand() * 2;
    ctx.beginPath();
    ctx.moveTo(x, y + 20 * g.s);
    ctx.lineTo(x + 13 * g.s, y);
    ctx.stroke();
  }
  // Low painted sill wall with botanical silhouettes.
  const wy = g.backY - 30 * g.s;
  ctx.fillStyle = vGrad(ctx, wy, g.backY, [[0, '#f4ead2'], [1, '#c9b995']]);
  ctx.fillRect(0, wy, g.W, g.backY - wy);
  rr(ctx, -5, wy, g.W + 10, 8 * g.s, 2);
  paint(ctx, '#fff8e6', 2);
  for (let x = 20 * g.s; x < g.W; x += 46 * g.s) {
    rr(ctx, x, wy + 13 * g.s, 30 * g.s, 12 * g.s, 3);
    ink(ctx, 1.6, 'rgba(90,70,40,0.5)');
  }
}

function hallWall(ctx: Ctx, g: Geo): void {
  const p = ERA_PALETTES[5]!;
  ctx.fillStyle = vGrad(ctx, 0, g.backY, [[0, '#0f0a2c'], [0.5, p.wall[0]], [1, '#4b3794']]);
  ctx.fillRect(0, 0, g.W, g.backY);
  const rand = rng(71);
  // Marble veins.
  for (let i = 0; i < 26; i++) {
    let x = rand() * g.W;
    let y = rand() * g.backY;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 4; k++) {
      x += (rand() - 0.3) * 30;
      y += (rand() - 0.2) * 30;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rgba(rand() < 0.3 ? '#ffdca0' : '#bfb0ff', 0.12 + rand() * 0.14);
    ctx.lineWidth = 0.6 + rand() * 1.4;
    ctx.stroke();
  }
  // Recessed gothic niches.
  const top = g.shelf.y - 74 * g.s;
  const nw = Math.min(108 * g.s, g.W * 0.3);
  for (const x of [g.cx - nw / 2]) {
    archPath(ctx, x, top, nw, g.backY - top);
    paint(ctx, vGrad(ctx, top, g.backY, [[0, '#1a1246'], [1, '#33246e']]), 3);
    archPath(ctx, x + 5 * g.s, top + 5 * g.s, nw - 10 * g.s, g.backY - top - 5 * g.s);
    ink(ctx, 2, p.frame[0]);
  }
  // Fluted marble columns with gilded capitals.
  const column = (cx: number, w: number): void => {
    const y0 = g.top - 6;
    ctx.fillStyle = 'rgba(6,2,20,0.4)';
    ctx.fillRect(cx - w / 2 + 7, y0, w, g.backY - y0);
    rr(ctx, cx - w / 2, y0, w, g.backY - y0, 2);
    paint(ctx, hGrad(ctx, cx - w / 2, cx + w / 2,
      [[0, '#8d7ad0'], [0.3, '#c9bcf4'], [0.55, '#7a67bd'], [1, '#332566']]), 2.6);
    for (const k of [-0.22, 0.08, 0.3]) {
      ctx.fillStyle = 'rgba(30,18,70,0.35)';
      ctx.fillRect(cx + w * k, y0 + 22 * g.s, 2.4 * g.s, g.backY - y0 - 40 * g.s);
    }
    for (const [y, h] of [[g.top + 8 * g.s, 15 * g.s], [g.backY - 18 * g.s, 18 * g.s]] as const) {
      rr(ctx, cx - w / 2 - 5 * g.s, y, w + 10 * g.s, h, 4);
      paint(ctx, hGrad(ctx, cx - w / 2, cx + w / 2, [[0, '#fff3bd'], [0.45, '#f0c25a'], [1, '#8f611a']]), 2.4);
      stud(ctx, cx, y + h / 2, 3.4 * g.s, '#6d3fc0', '#e0c8ff', 1.2);
    }
  };
  const cw = 30 * g.s;
  column(g.win.x + g.win.w + 16 * g.s, cw * 0.7);
  column(g.W - 8 * g.s, cw);
  column(2 * g.s, cw);
  // Gilded cornice and dado.
  for (const [y, h] of [[g.top - 8 * g.s, 12 * g.s], [g.backY - 34 * g.s, 6 * g.s]] as const) {
    rr(ctx, -5, y, g.W + 10, h, 1);
    paint(ctx, hGrad(ctx, 0, g.W, [[0, '#a5701f'], [0.3, '#fff0ae'], [0.55, '#e6b64c'], [1, '#8f611a']]), 2);
  }
  // Floor-standing crystal formations glowing by the wall.
  const formation = (x: number, k: number, colors: string[]): void => {
    glow(ctx, x, g.backY - 26 * g.s, 62 * g.s * k, '150,120,255', 0.5);
    crystal(ctx, x - 13 * g.s * k, g.backY, 12 * g.s * k, 36 * g.s * k, -0.3, colors[1]!);
    crystal(ctx, x + 14 * g.s * k, g.backY, 11 * g.s * k, 30 * g.s * k, 0.34, colors[2]!);
    crystal(ctx, x, g.backY, 17 * g.s * k, 58 * g.s * k, 0.02, colors[0]!);
    sparkle(ctx, x - 2, g.backY - 48 * g.s * k, 6 * g.s, '#ffffff');
  };
  formation(g.cx - g.r * 1.3, 1, ['#5fd8ff', '#b07bff', '#ff8fd0']);
  formation(g.cx + g.r * 1.36, 0.85, ['#c58bff', '#5fe8c8', '#7aa8ff']);
  for (let i = 0; i < 34; i++) {
    sparkle(ctx, rand() * g.W, g.top + rand() * (g.backY - g.top), 1.2 + rand() * 2.4,
      `rgba(225,220,255,${0.3 + rand() * 0.5})`);
  }
}

const WALLS = [crateWall, plasterWall, pegboardWall, damaskWall, conservatoryWall, hallWall];

/** Ceiling beam behind the top HUD. */
function ceiling(ctx: Ctx, g: Geo, era: number): void {
  if (era >= 4 || g.top < 20) return;
  const h = g.top - 4;
  const base = ['#3b271c', '#8a5328', '#5a371f', '#2d1011'][era]!;
  wood(ctx, 0, 0, g.W, h, { base, dark: '#160a08', light: tone(base, 0.3), seed: 80 + era, knots: 2 });
  ctx.fillStyle = 'rgba(12,6,12,0.3)';
  ctx.fillRect(0, h, g.W, 10 * g.s);
  rr(ctx, -5, -5, g.W + 10, h + 5, 2);
  ink(ctx, 2.8);
  if (era === 3) {
    ctx.fillStyle = hGrad(ctx, 0, g.W, [[0, '#a5701f'], [0.35, '#ffe08c'], [1, '#8f611a']]);
    ctx.fillRect(0, h - 8 * g.s, g.W, 4 * g.s);
  }
}

// ---------------------------------------------------------------- windows

type Scene = (ctx: Ctx, r: Rect, s: number) => void;

function sky(ctx: Ctx, r: Rect, stops: Array<[number, string]>): void {
  ctx.fillStyle = vGrad(ctx, r.y, r.y + r.h, stops);
  ctx.fillRect(r.x, r.y, r.w, r.h);
}

function hill(ctx: Ctx, r: Rect, baseY: number, amp: number, phase: number, color: string): void {
  ctx.beginPath();
  ctx.moveTo(r.x, r.y + r.h);
  for (let i = 0; i <= 12; i++) {
    const x = r.x + (r.w * i) / 12;
    ctx.lineTo(x, baseY + Math.sin(i * 0.55 + phase) * amp);
  }
  ctx.lineTo(r.x + r.w, r.y + r.h);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

const SCENES: Scene[] = [
  // Dusk over rooftops, seen through a grimy pane.
  (ctx, r, s) => {
    sky(ctx, r, [[0, '#33234a'], [0.6, '#8a4a62'], [1, '#e08a54']]);
    glow(ctx, r.x + r.w * 0.66, r.y + r.h * 0.7, r.w * 0.55, '255,190,110', 0.8);
    ctx.fillStyle = '#2a1a2c';
    poly(ctx, [
      [r.x, r.y + r.h * 0.8], [r.x + r.w * 0.22, r.y + r.h * 0.64], [r.x + r.w * 0.44, r.y + r.h * 0.82],
      [r.x + r.w * 0.6, r.y + r.h * 0.72], [r.x + r.w * 0.6, r.y + r.h * 0.6], [r.x + r.w * 0.7, r.y + r.h * 0.6],
      [r.x + r.w * 0.72, r.y + r.h * 0.76], [r.x + r.w, r.y + r.h * 0.86], [r.x + r.w, r.y + r.h],
      [r.x, r.y + r.h],
    ]);
    ctx.fill();
    ctx.fillStyle = '#ffcf7a';
    ctx.fillRect(r.x + r.w * 0.2, r.y + r.h * 0.82, 5 * s, 6 * s);
    sparkle(ctx, r.x + r.w * 0.24, r.y + r.h * 0.2, 3 * s, 'rgba(255,240,220,0.8)');
  },
  // Bright day over green hills.
  (ctx, r, s) => {
    sky(ctx, r, [[0, '#5fb8f0'], [0.75, '#cdeffb'], [1, '#fdf2c8']]);
    glow(ctx, r.x + r.w * 0.26, r.y + r.h * 0.2, r.w * 0.45, '255,246,190', 0.95);
    circle(ctx, r.x + r.w * 0.26, r.y + r.h * 0.2, 9 * s);
    ctx.fillStyle = '#fff8d0';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (const [dx, dy, k] of [[0.68, 0.3, 1], [0.8, 0.31, 0.72], [0.57, 0.33, 0.65]] as const) {
      circle(ctx, r.x + r.w * dx, r.y + r.h * dy, 10 * s * k);
      ctx.fill();
    }
    hill(ctx, r, r.y + r.h * 0.62, 7 * s, 0.6, '#9ed06a');
    hill(ctx, r, r.y + r.h * 0.76, 8 * s, 3.4, '#5fa84e');
    const tx = r.x + r.w * 0.74;
    const ty = r.y + r.h * 0.68;
    ctx.fillStyle = '#6b4326';
    ctx.fillRect(tx - 2.5 * s, ty, 5 * s, 18 * s);
    for (const [dx, dy, k] of [[0, -5, 12], [-9, 2, 9], [9, 2, 9]] as const) {
      circle(ctx, tx + dx * s, ty + dy * s, k * s);
      paint(ctx, '#3d8a44', 1.4);
    }
    hill(ctx, r, r.y + r.h * 0.9, 5 * s, 1.8, '#468a3c');
  },
  // Late afternoon over town roofs.
  (ctx, r, s) => {
    sky(ctx, r, [[0, '#6c9ac8'], [0.55, '#f3cf94'], [1, '#f7a862']]);
    glow(ctx, r.x + r.w * 0.3, r.y + r.h * 0.42, r.w * 0.6, '255,226,150', 0.95);
    const rand = rng(8);
    for (const [row, color] of [[0.66, '#a4667a'], [0.8, '#70435c']] as const) {
      for (let x = r.x - 6; x < r.x + r.w; ) {
        const w = (18 + rand() * 18) * s;
        const y = r.y + r.h * (row + rand() * 0.08 - 0.04);
        poly(ctx, [[x, y], [x + w / 2, y - (10 + rand() * 10) * s], [x + w, y], [x + w, r.y + r.h], [x, r.y + r.h]]);
        ctx.fillStyle = color;
        ctx.fill();
        if (rand() < 0.7) {
          ctx.fillStyle = '#ffe49a';
          ctx.fillRect(x + w * 0.35, y + 4 * s, 4 * s, 6 * s);
        }
        x += w;
      }
    }
  },
  // Golden sunset over mountains.
  (ctx, r, s) => {
    sky(ctx, r, [[0, '#3b2a6e'], [0.45, '#c4558a'], [0.75, '#ff9a5c'], [1, '#ffd58a']]);
    glow(ctx, r.x + r.w * 0.5, r.y + r.h * 0.62, r.w * 0.7, '255,214,140', 0.95);
    circle(ctx, r.x + r.w * 0.5, r.y + r.h * 0.62, 15 * s);
    ctx.fillStyle = '#fff0b8';
    ctx.fill();
    const m = (pts: Array<[number, number]>, color: string): void => {
      poly(ctx, pts.map(([x, y]) => [r.x + r.w * x, r.y + r.h * y] as const));
      ctx.fillStyle = color;
      ctx.fill();
    };
    m([[0, 0.72], [0.22, 0.52], [0.48, 0.78], [0.72, 0.56], [1, 0.74], [1, 1], [0, 1]], '#7a3d72');
    m([[0, 0.84], [0.34, 0.68], [0.62, 0.88], [0.86, 0.76], [1, 0.84], [1, 1], [0, 1]], '#43224e');
    for (const [x, y, k] of [[0.18, 0.18, 3], [0.82, 0.12, 2.4], [0.66, 0.3, 1.8]] as const) {
      sparkle(ctx, r.x + r.w * x, r.y + r.h * y, k * s, '#fff2d8');
    }
  },
  // Open arched window onto the sunlit garden.
  (ctx, r, s) => {
    sky(ctx, r, [[0, '#6cc4f2'], [0.7, '#d8f6f4'], [1, '#fff0bc']]);
    glow(ctx, r.x + r.w * 0.3, r.y + r.h * 0.22, r.w * 0.6, '255,250,200', 1);
    hill(ctx, r, r.y + r.h * 0.62, 8 * s, 1.1, '#9fdc8e');
    const rand = rng(12);
    for (let i = 0; i < 26; i++) {
      const x = r.x + rand() * r.w;
      const y = r.y + r.h * (0.66 + rand() * 0.34);
      circle(ctx, x, y, (7 + rand() * 9) * s);
      ctx.fillStyle = ['#4f9f58', '#67b862', '#3c8a52'][i % 3]!;
      ctx.fill();
    }
    for (let i = 0; i < 16; i++) {
      circle(ctx, r.x + rand() * r.w, r.y + r.h * (0.68 + rand() * 0.3), 2.6 * s);
      ctx.fillStyle = ['#ff8fb0', '#ffd45a', '#ffffff', '#c58bff'][i % 4]!;
      ctx.fill();
    }
  },
  // Aurora night over crystal peaks.
  (ctx, r, s) => {
    sky(ctx, r, [[0, '#090826'], [0.55, '#182a6c'], [1, '#4a3aa0']]);
    const band = (y: number, color: string, ph: number): void => {
      ctx.beginPath();
      for (let i = 0; i <= 16; i++) {
        const x = r.x + (r.w * i) / 16;
        const py = r.y + r.h * y + Math.sin(i * 0.5 + ph) * 9 * s;
        if (i) ctx.lineTo(x, py);
        else ctx.moveTo(x, py);
      }
      for (const [w, a] of [[30, 0.1], [18, 0.16], [8, 0.3]] as const) {
        ctx.lineWidth = w * s;
        ctx.strokeStyle = rgba(color, a);
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    };
    band(0.28, '#4dffc4', 0.4);
    band(0.42, '#c97bff', 2.4);
    circle(ctx, r.x + r.w * 0.7, r.y + r.h * 0.18, 9 * s);
    ctx.fillStyle = '#f4f7ff';
    ctx.fill();
    glow(ctx, r.x + r.w * 0.7, r.y + r.h * 0.18, 28 * s, '200,215,255', 0.7);
    const rand = rng(13);
    for (let i = 0; i < 26; i++) {
      sparkle(ctx, r.x + rand() * r.w, r.y + rand() * r.h * 0.6, (0.8 + rand() * 2) * s, '#eef0ff');
    }
    for (const [x, h, w, c] of [
      [0.12, 0.34, 0.22, '#5a49b8'], [0.82, 0.4, 0.26, '#5a49b8'], [0.38, 0.28, 0.22, '#7f64d8'],
      [0.62, 0.22, 0.2, '#7f64d8'], [0.02, 0.2, 0.2, '#9b7ee8'], [0.98, 0.22, 0.2, '#9b7ee8'],
    ] as const) {
      crystal(ctx, r.x + r.w * x, r.y + r.h + 2, r.w * w, r.h * h, 0, c);
    }
  },
];

function windowPath(ctx: Ctx, era: number, x: number, y: number, w: number, h: number): void {
  if (era === 4 || era === 5 || era === 3) {
    archPath(ctx, x, y, w, h);
  } else {
    rr(ctx, x, y, w, h, era === 0 ? 2 : 6);
  }
}

function drawWindow(ctx: Ctx, g: Geo, era: number): void {
  const p = ERA_PALETTES[era]!;
  const s = g.s;
  const r = g.win;
  const f = (era === 0 ? 8 : 10) * s;
  const tilt = era === 0 ? -0.035 : 0;
  ctx.save();
  ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
  ctx.rotate(tilt);
  ctx.translate(-r.x - r.w / 2, -r.y - r.h / 2);
  // Cast shadow, frame, glass.
  windowPath(ctx, era, r.x - f + 6, r.y - f + 7, r.w + f * 2, r.h + f * 2);
  ctx.fillStyle = 'rgba(15,6,16,0.34)';
  ctx.fill();
  windowPath(ctx, era, r.x - f, r.y - f, r.w + f * 2, r.h + f * 2);
  paint(ctx, hGrad(ctx, r.x - f, r.x + r.w + f, [[0, p.frame[1]], [0.3, p.frame[0]], [1, tone(p.frame[0], -0.4)]]), 3);
  ctx.save();
  windowPath(ctx, era, r.x, r.y, r.w, r.h);
  ctx.clip();
  SCENES[era]!(ctx, r, s);
  // Inner reveal shadow.
  ctx.fillStyle = 'rgba(20,10,30,0.28)';
  ctx.fillRect(r.x, r.y, 5 * s, r.h);
  ctx.fillRect(r.x, r.y, r.w, 6 * s);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  poly(ctx, [[r.x + r.w * 0.08, r.y + r.h], [r.x + r.w * 0.6, r.y], [r.x + r.w * 0.78, r.y], [r.x + r.w * 0.26, r.y + r.h]]);
  ctx.fill();
  ctx.restore();
  windowPath(ctx, era, r.x, r.y, r.w, r.h);
  ink(ctx, 2.8);
  // Mullions.
  const mull = (x0: number, y0: number, x1: number, y1: number): void => {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ink(ctx, 6.5 * s + 1);
    ink(ctx, 4 * s, p.frame[0]);
  };
  if (era !== 4) {
    mull(r.x + r.w / 2, r.y + 1, r.x + r.w / 2, r.y + r.h - 1);
    mull(r.x + 1, r.y + r.h * 0.52, r.x + r.w - 1, r.y + r.h * 0.52);
  }
  if (era === 3 || era === 5) {
    ctx.beginPath();
    ctx.ellipse(r.x + r.w / 2, r.y + r.w / 2, r.w * 0.27, r.w * 0.27, 0, 0, Math.PI * 2);
    ink(ctx, 4.5 * s);
    ink(ctx, 2.4 * s, p.frame[1]);
    stud(ctx, r.x + r.w / 2, r.y - f * 0.45, 5 * s, era === 3 ? '#8e1f3b' : '#6d3fc0', '#ffd0ea', 1.6);
  }
  if (era === 0) {
    // Cracked pane and a board nailed across one corner.
    ctx.strokeStyle = 'rgba(245,235,255,0.7)';
    ctx.lineWidth = 1.1;
    const ox = r.x + r.w * 0.76;
    const oy = r.y + r.h * 0.32;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + Math.cos(i * 1.15 + 0.3) * 13 * s, oy + Math.sin(i * 1.15 + 0.3) * 15 * s);
      ctx.lineTo(ox + Math.cos(i * 1.15 + 0.5) * 24 * s, oy + Math.sin(i * 1.15 + 0.5) * 26 * s);
    }
    ctx.stroke();
    ctx.save();
    ctx.translate(r.x + r.w * 0.42, r.y + r.h * 0.83);
    ctx.rotate(-0.34);
    wood(ctx, -r.w * 0.68, -9 * s, r.w * 1.36, 18 * s, { base: '#85603f', dark: '#3a2113', light: '#bd9368', seed: 90, knots: 1 });
    rr(ctx, -r.w * 0.68, -9 * s, r.w * 1.36, 18 * s, 2);
    ink(ctx, 2.2);
    for (const nx of [-r.w * 0.56, r.w * 0.56]) stud(ctx, nx, 0, 2.6 * s, '#4c4642', '#a49c92', 1.2);
    ctx.restore();
  }
  // Sill.
  const sy = r.y + r.h + f - 3 * s;
  if (era === 4) {
    // Open shutters and a flower box.
    for (const d of [-1, 1]) {
      const hx = d < 0 ? r.x - f : r.x + r.w + f;
      poly(ctx, [[hx, r.y + r.w * 0.45], [hx + d * 13 * s, r.y + r.w * 0.52], [hx + d * 13 * s, sy - 8 * s], [hx, sy - 2]]);
      paint(ctx, d < 0 ? '#6fa386' : '#4f8068', 2.2);
    }
  }
  wood(ctx, r.x - f - 6 * s, sy, r.w + f * 2 + 12 * s, 10 * s, {
    base: era === 4 ? '#f2e8d0' : p.frame[0], dark: tone(p.frame[0], -0.45), light: p.frame[1], seed: 91,
    grain: era >= 3 ? 0.4 : 1,
  });
  rr(ctx, r.x - f - 6 * s, sy, r.w + f * 2 + 12 * s, 10 * s, 3);
  ink(ctx, 2.6);
  ctx.restore();
  if (era === 1) {
    ctx.save();
    ctx.translate(r.x + r.w * 0.2, sy);
    ctx.scale(s, s);
    plant(ctx, 20, 17, '#c8673f', 4);
    ctx.restore();
  }
  if (era === 4) {
    ctx.save();
    ctx.translate(r.x + r.w / 2, sy + 9 * s);
    ctx.scale(s, s);
    for (let i = 0; i < 16; i++) {
      leaf(ctx, -44 + i * 5.8, -6, 13, -Math.PI / 2 + ((i % 5) - 2) * 0.4, i % 2 ? '#3f9a54' : '#6cc15e', 1.3);
    }
    for (let i = 0; i < 7; i++) {
      circle(ctx, -36 + i * 12, -15 - (i % 2) * 5, 4.4);
      paint(ctx, ['#ff7fa8', '#ffcf4a', '#ff9a5c'][i % 3]!, 1.4);
    }
    rr(ctx, -48, -8, 96, 14, 4);
    paint(ctx, '#c8673f', 2.2);
    ctx.restore();
  }
  if (era === 3) {
    // Crimson drapes on a gold rod.
    const rodY = r.y - f - 4 * s;
    for (const d of [-1, 1]) {
      const edge = d < 0 ? r.x - f - 8 * s : r.x + r.w + f + 8 * s;
      const inner = edge - d * r.w * 0.32;
      ctx.beginPath();
      ctx.moveTo(edge, rodY);
      ctx.lineTo(inner, rodY);
      ctx.bezierCurveTo(inner, r.y + r.h * 0.3, edge - d * 4 * s, r.y + r.h * 0.46, edge - d * 9 * s, r.y + r.h * 0.66);
      ctx.bezierCurveTo(edge - d * 16 * s, r.y + r.h * 0.84, edge - d * 17 * s, r.y + r.h, edge - d * 20 * s, sy + 14 * s);
      ctx.lineTo(edge + d * 4 * s, sy + 10 * s);
      ctx.closePath();
      paint(ctx, hGrad(ctx, Math.min(edge, inner), Math.max(edge, inner),
        [[0, '#b92a48'], [0.3, '#7d1130'], [0.55, '#c23152'], [1, '#64092a']]), 2.6);
      rr(ctx, edge - (d > 0 ? 14 * s : 0), r.y + r.h * 0.63, 14 * s, 8 * s, 3);
      paint(ctx, '#e6b64c', 2);
    }
    rr(ctx, r.x - f - 14 * s, rodY - 4 * s, r.w + f * 2 + 28 * s, 6 * s, 3);
    paint(ctx, '#e6b64c', 2.2);
    for (const x of [r.x - f - 14 * s, r.x + r.w + f + 14 * s]) stud(ctx, x, rodY - s, 5.5 * s, '#a5701f', '#fff0b4', 2);
  }
}

export function paintWallAndWindow(ctx: Ctx, g: Geo, era: number): void {
  WALLS[era]!(ctx, g);
  ceiling(ctx, g, era);
  drawWindow(ctx, g, era);
  ctx.fillStyle = INK;
  ctx.fillRect(0, g.backY - 1.5, g.W, 3);
}
