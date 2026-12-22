/** Foreground framing shared by every era: a beam overhead, a post at each side and two braces. */
import { type Ctx, type Geo, ao, circle, hGrad, ink, leaf, metal, rng, rr, stud, tone, vGrad, wood } from './bgPaint';
import { ERA_PALETTES } from './palettes';

export const postWidth = (g: Geo): number => 12 * g.s;
export const beamBottom = (g: Geo): number => g.top + 9 * g.s;

function post(ctx: Ctx, g: Geo, era: number, left: boolean): void {
  const s = g.s;
  const pw = postWidth(g);
  const x = left ? -3 : g.W - pw;
  const w = pw + 3;
  const h = g.backY;
  const [base, dark, light] = ERA_PALETTES[era]!.frame;
  const [t, hi] = ERA_PALETTES[era]!.trim;
  ao(ctx, left ? pw : g.W - pw - 16 * s, 0, 16 * s, h, left ? 'left' : 'right', 0.42);
  if (era < 4) {
    wood(ctx, x, 0, w, h, { base, dark, light, seed: 80 + era * 3 + (left ? 0 : 1), vertical: true, knots: era === 0 ? 2 : 0 });
  } else if (era === 4) {
    ctx.fillStyle = hGrad(ctx, x, x + w, [[0, '#c9c0a6'], [0.4, '#fffdf2'], [1, '#a89e84']]);
    ctx.fillRect(x, 0, w, h);
  } else {
    ctx.fillStyle = hGrad(ctx, x, x + w, [[0, '#4a3a96'], [0.35, '#b9aaf0'], [0.6, '#6a58b0'], [1, '#241a54']]);
    ctx.fillRect(x, 0, w, h);
    for (const k of [0.32, 0.64]) {
      ctx.fillStyle = 'rgba(20,10,60,0.35)';
      ctx.fillRect(x + w * k, 0, 1.6 * s, h);
    }
  }
  rr(ctx, x, -4, w, h + 4, 1);
  ink(ctx, 2.6);
  // Foot block where the post meets the bench.
  const fh = 16 * s;
  rr(ctx, x - 2, h - fh, w + 5, fh, 3);
  ctx.fillStyle = era >= 2 ? metal(ctx, x, x + w, t, hi) : vGrad(ctx, h - fh, h, [[0, tone(base, 0.12)], [1, tone(base, -0.3)]]);
  ctx.fill();
  ink(ctx, 2.4);
  if (era < 2) {
    for (let y = beamBottom(g) + 58 * s; y < h - 30 * s; y += 76 * s) {
      stud(ctx, left ? pw * 0.45 : g.W - pw * 0.45, y, 2.6 * s, era === 0 ? '#3f3a37' : '#6b4320', era === 0 ? '#a8a098' : '#eec084', 1.2);
    }
  }
}

function brace(ctx: Ctx, g: Geo, era: number, left: boolean): void {
  const s = g.s;
  const pw = postWidth(g);
  const by = beamBottom(g);
  const len = 30 * s;
  const [base, dark] = ERA_PALETTES[era]!.frame;
  const [t, hi] = ERA_PALETTES[era]!.trim;
  ctx.save();
  if (!left) {
    ctx.translate(g.W, 0);
    ctx.scale(-1, 1);
  }
  if (era >= 4 || era === 2) {
    // Scrolled metal bracket.
    ctx.beginPath();
    ctx.moveTo(pw, by + len);
    ctx.quadraticCurveTo(pw + 2 * s, by + 2 * s, pw + len, by);
    ctx.moveTo(pw, by + len * 0.5);
    ctx.bezierCurveTo(pw + 16 * s, by + len * 0.62, pw + 20 * s, by + 6 * s, pw + 9 * s, by + 8 * s);
    ink(ctx, 5.4 * s);
    ink(ctx, 2.6 * s, era === 4 ? '#f4efdd' : hi);
  } else {
    ctx.beginPath();
    ctx.moveTo(pw - 1, by + len);
    ctx.quadraticCurveTo(pw + 4 * s, by + 4 * s, pw + len, by - 1);
    ctx.lineTo(pw - 1, by - 1);
    ctx.closePath();
    ctx.fillStyle = tone(base, -0.08);
    ctx.fill();
    ink(ctx, 2.4);
    ctx.beginPath();
    ctx.moveTo(pw + 2 * s, by + len - 9 * s);
    ctx.quadraticCurveTo(pw + 6 * s, by + 6 * s, pw + len - 8 * s, by + 2 * s);
    ink(ctx, 1.4, era === 3 ? t : dark);
  }
  ctx.restore();
}

function beam(ctx: Ctx, g: Geo, era: number): void {
  const s = g.s;
  const h = beamBottom(g);
  const [base, dark, light] = ERA_PALETTES[era]!.frame;
  const [t, hi] = ERA_PALETTES[era]!.trim;
  ao(ctx, 0, h, g.W, 18 * s, 'top', era === 4 ? 0.25 : 0.55);
  if (era < 4) {
    wood(ctx, 0, 0, g.W, h, { base: tone(base, -0.14), dark, light, seed: 85 + era, knots: era === 0 ? 2 : 0, grain: 0.7 });
  } else {
    ctx.fillStyle = vGrad(ctx, 0, h, era === 4 ? [[0, '#d8d0b8'], [1, '#fffaea']] : [[0, '#120a34'], [1, '#2d216a']]);
    ctx.fillRect(0, 0, g.W, h);
  }
  if (era >= 3) {
    ctx.fillStyle = metal(ctx, 0, g.W, t, hi);
    ctx.fillRect(0, h - 6 * s, g.W, 4 * s);
  }
  if (era === 5) {
    for (let x = g.cx % (18 * s); x < g.W; x += 18 * s) {
      circle(ctx, x, h - 10 * s, 2 * s);
      ctx.fillStyle = '#eec059';
      ctx.fill();
    }
  }
  rr(ctx, -5, -5, g.W + 10, h + 5, 2);
  ink(ctx, 2.8);
  ctx.fillStyle = 'rgba(255,230,195,0.22)';
  ctx.fillRect(0, h - 2.6, g.W, 1.3);
}

/** Valance and side curtains for the velvet era. */
function curtains(ctx: Ctx, g: Geo): void {
  const s = g.s;
  const by = beamBottom(g);
  const cloth = (x0: number, x1: number): CanvasGradient => hGrad(ctx, x0, x1,
    [[0, '#4c0820'], [0.3, '#a82342'], [0.5, '#6a0c2a'], [0.75, '#b82a4a'], [1, '#54091f']]);
  for (const d of [-1, 1]) {
    const edge = d < 0 ? -4 : g.W + 4;
    const reach = 24 * s;
    ctx.beginPath();
    ctx.moveTo(edge, by - 4);
    ctx.lineTo(edge - d * (reach + 16 * s), by - 4);
    ctx.bezierCurveTo(edge - d * reach, by + 50 * s, edge - d * 12 * s, by + 70 * s, edge - d * 13 * s, by + 92 * s);
    ctx.bezierCurveTo(edge - d * 26 * s, by + 120 * s, edge - d * reach, g.wainY, edge - d * 21 * s, g.backY - 6 * s);
    ctx.lineTo(edge, g.backY - 2 * s);
    ctx.closePath();
    ctx.fillStyle = cloth(Math.min(edge, edge - d * reach), Math.max(edge, edge - d * reach));
    ctx.fill();
    ink(ctx, 2.6);
    rr(ctx, Math.min(edge, edge - d * 17 * s), by + 88 * s, 17 * s, 9 * s, 3);
    ctx.fillStyle = '#e3b347';
    ctx.fill();
    ink(ctx, 2);
  }
  // Swags along the top.
  const n = Math.max(3, Math.round(g.W / (104 * s)));
  const w = g.W / n;
  for (let i = 0; i < n; i++) {
    ctx.beginPath();
    ctx.moveTo(i * w, by - 4);
    ctx.quadraticCurveTo(i * w + w / 2, by + 30 * s, (i + 1) * w, by - 4);
    ctx.closePath();
    ctx.fillStyle = cloth(i * w, (i + 1) * w);
    ctx.fill();
    ink(ctx, 2.4);
    ctx.beginPath();
    ctx.moveTo(i * w + 6, by - 1);
    ctx.quadraticCurveTo(i * w + w / 2, by + 24 * s, (i + 1) * w - 6, by - 1);
    ink(ctx, 1.6 * s, '#f2ca66');
  }
  for (let i = 1; i < n; i++) stud(ctx, i * w, by - 1, 4.6 * s, '#a5701f', '#fff0b4', 1.6);
}

/** Ivy gathered in the upper corners of the conservatory (the loose strands are animated). */
function ivyCorners(ctx: Ctx, g: Geo): void {
  const s = g.s;
  const rand = rng(48);
  const by = beamBottom(g);
  for (const d of [-1, 1]) {
    const edge = d < 0 ? 0 : g.W;
    for (let i = 0; i < 20; i++) {
      const down = i % 2 === 0;
      const t = rand();
      const x = edge - d * (down ? rand() * 14 * s : t * 70 * s);
      const y = down ? by + t * 80 * s : by - 6 * s + rand() * 12 * s;
      leaf(ctx, x, y, (10 + rand() * 9) * s, rand() * 6.28, ['#367f48', '#4fa055', '#74bd60'][i % 3]!, 1.3);
    }
  }
}

function cobweb(ctx: Ctx, g: Geo): void {
  const s = g.s;
  const x = postWidth(g);
  const y = beamBottom(g);
  const r = 46 * s;
  const ang = (i: number): number => (i / 4) * (Math.PI / 2);
  ctx.strokeStyle = 'rgba(235,225,215,0.22)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang(i)) * r, y + Math.sin(ang(i)) * r);
  }
  for (let k = 1; k <= 4; k++) {
    const d = (r * k) / 4.4;
    for (let i = 0; i < 4; i++) {
      ctx.moveTo(x + Math.cos(ang(i)) * d, y + Math.sin(ang(i)) * d);
      const m = (ang(i) + ang(i + 1)) / 2;
      ctx.quadraticCurveTo(x + Math.cos(m) * d * 0.8, y + Math.sin(m) * d * 0.8,
        x + Math.cos(ang(i + 1)) * d, y + Math.sin(ang(i + 1)) * d);
    }
  }
  ctx.stroke();
}

export function paintFrame(ctx: Ctx, g: Geo, era: number): void {
  post(ctx, g, era, true);
  post(ctx, g, era, false);
  beam(ctx, g, era);
  if (era !== 3) {
    brace(ctx, g, era, true);
    brace(ctx, g, era, false);
  }
  if (era === 0) cobweb(ctx, g);
  if (era === 3) curtains(ctx, g);
  if (era === 4) ivyCorners(ctx, g);
}
