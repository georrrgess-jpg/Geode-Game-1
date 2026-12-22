/**
 * Foreground framing and finish shared by every era: a beam overhead and a post at each side, then
 * coloured light, soft glows and two swags of cut-glass lanterns. Baked once.
 */
import { type Ctx, type Geo, ao, glow, rng } from './bgPaint';
import { FRAMES, art, place, tinted } from './bgArt';
import { band } from './bgBench';
import { ERA_PALETTES } from './palettes';

export function paintFrame(ctx: Ctx, g: Geo, era: number): void {
  const s = g.s;
  const img = art(`bench-${era}`);
  const pw = 12 * s;
  const beam = 16 * s;
  const tw = (beam * 6.4) / 0.44;
  ao(ctx, pw, 0, 16 * s, g.backY, 'left', 0.42);
  ao(ctx, g.W - pw - 16 * s, 0, 16 * s, g.backY, 'right', 0.42);
  ao(ctx, 0, g.top + 9 * s, g.W, 18 * s, 'top', 0.45);
  if (!img) return;
  // Posts: the beam stood on end.
  for (const x of [-2, g.W - pw]) {
    ctx.save();
    ctx.translate(x + pw + 2, 0);
    ctx.rotate(Math.PI / 2);
    for (let y = 0; y < g.backY; y += tw) {
      const w = Math.min(tw, g.backY - y);
      ctx.save();
      ctx.beginPath();
      ctx.rect(y, 0, w, pw + 2);
      ctx.clip();
      band(ctx, img, 3.74, 4.18, y, 0, tw, pw + 2);
      ctx.restore();
    }
    ctx.restore();
  }
  for (let x = g.cx - tw / 2 - Math.ceil(g.cx / tw) * tw; x < g.W; x += tw) {
    band(ctx, img, 3.74, 4.18, x, g.top - 6 * s, tw + 0.6, beam);
  }
}

function rgbOf(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}

/** Coloured light from the sides that ties the pieces together and keeps every era saturated. */
function tintLight(ctx: Ctx, g: Geo, era: number): void {
  const [left, right] = ERA_PALETTES[era]!.tint;
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  const grad = ctx.createLinearGradient(0, g.top, g.W, g.bottom);
  grad.addColorStop(0, left);
  grad.addColorStop(0.5, '#ffb45c');
  grad.addColorStop(1, right);
  ctx.globalAlpha = era === 4 ? 0.18 : 0.3;
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, g.W, g.H);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'screen';
  const reach = Math.max(g.r * 2.2, g.W * 0.34);
  const k = era === 4 ? 0.08 : 0.18;
  glow(ctx, 0, g.gy - g.r * 0.6, reach, rgbOf(left), k);
  glow(ctx, g.W, g.gy + g.r * 0.2, reach, rgbOf(right), k * 0.9);
  ctx.restore();
}

function bokeh(ctx: Ctx, g: Geo, era: number): void {
  const pal = ERA_PALETTES[era]!;
  const rand = rng(900 + era);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const span = Math.max(40, g.backY - g.top);
  const n = Math.round(8 + g.W / 70);
  for (let i = 0; i < n; i++) {
    // kept to the flanks, clear of the rock
    const side = rand();
    const x = i % 2 ? side * g.W * 0.3 : g.W * (0.7 + side * 0.3);
    const y = g.top + rand() * span * 0.85;
    glow(ctx, x, y, (6 + rand() * 12) * g.s, rgbOf(pal.jewels[i % 3]!), 0.14 + rand() * 0.18);
  }
  ctx.restore();
}

/** A sagging cord of little cut-glass lanterns from each top corner. */
function lanterns(ctx: Ctx, g: Geo, era: number): void {
  const s = g.s;
  const pal = ERA_PALETTES[era]!;
  const y0 = g.top + 8 * s;
  const reach = Math.min(g.W * 0.36, 190 * s);
  const sag = 22 * s;
  for (const dir of [1, -1]) {
    const x0 = dir === 1 ? 0 : g.W;
    const at = (k: number): [number, number] => [x0 + dir * reach * k, y0 + sag * 4 * k * (1 - k) * 0.8 + sag * 0.2 * (1 - k)];
    ctx.beginPath();
    for (let i = 0; i <= 14; i++) {
      const [x, y] = at(i / 14);
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.lineWidth = 1.5 * s;
    ctx.strokeStyle = 'rgba(48,14,30,0.9)';
    ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const [x, y] = at(0.1 + i * 0.19);
      const color = pal.jewels[(i + (dir === 1 ? 0 : 1)) % 3]!;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      glow(ctx, x, y + 9 * s, 19 * s, rgbOf(color), 0.65);
      ctx.restore();
      place(ctx, tinted('drop', color), FRAMES.drop, x, y + 8 * s, s);
    }
  }
}

export function paintTrimmings(ctx: Ctx, g: Geo, era: number): void {
  tintLight(ctx, g, era);
  bokeh(ctx, g, era);
  lanterns(ctx, g, era);
}
