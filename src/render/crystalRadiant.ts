/**
 * The shining treatment of a Radiant crystal: its own specimen, lit from within by white gold, with a
 * rim of light, a slow pale sweep across the facets and glints on its real tips. The lit copies are
 * painted once per crystal and size; after that only small pictures are drawn.
 */
import type { CrystalDef } from '../shared/types';
import { drawSpecimenSprite } from './crystalArt';
import { CRYSTAL_TIPS } from './crystalMeta';
import { sparkle } from './fxMath';
import { glowSprite } from './fxSprites';
import { bucket, clamp, dprOf, makeCanvas, reducedMotion, remember, rgb, TAU, type Ctx } from './geodeUtil';
import { sprite } from './sprites';

export const RADIANT_LIGHT = '#FFF0B8';
export const RADIANT_GOLD = '#FFD25A';

/** The crystal in its new light, and only its shape in pale gold, for the sweep. */
const arts = new Map<string, HTMLCanvasElement>();
const lits = new Map<string, HTMLCanvasElement>();
const KEEP = 16;
let scratch: HTMLCanvasElement | null = null;

const keyOf = (c: CrystalDef, px: number): string => `${c.id}|${px}|${sprite(`crystal/${c.id}`) ? 'a' : 'p'}`;

/** The shape alone in the scratch, its soft halo dropped, filled with `fill`. */
function shape(c: CrystalDef, px: number, css: number, fill: string): Ctx {
  scratch ??= document.createElement('canvas');
  scratch.width = scratch.height = px;
  const s = scratch.getContext('2d')!;
  s.imageSmoothingQuality = 'high';
  drawSpecimenSprite(s, c, px / 2, px / 2, px, css, false);
  s.globalCompositeOperation = 'destination-in';
  for (let i = 0; i < 4; i++) drawSpecimenSprite(s, c, px / 2, px / 2, px, css, false);
  s.globalCompositeOperation = 'source-in';
  s.fillStyle = fill;
  s.fillRect(0, 0, px, px);
  return s;
}

/** The two copies are painted and kept apart: a rationed run may stop between them. */
function litOf(c: CrystalDef, px: number, css: number): HTMLCanvasElement {
  const key = keyOf(c, px);
  const hit = lits.get(key);
  if (hit) return hit;
  const size = Math.min(px, 320);
  const lit = makeCanvas(size, size);
  shape(c, px, css, '#FFF6D8');
  lit.getContext('2d')!.drawImage(scratch!, 0, 0, size, size);
  return remember(lits, key, lit, KEEP);
}

function artOf(c: CrystalDef, px: number, css: number): HTMLCanvasElement {
  const key = keyOf(c, px);
  const hit = arts.get(key);
  if (hit) return hit;
  const art = makeCanvas(px, px);
  const a = art.getContext('2d')!;
  a.imageSmoothingQuality = 'high';
  // stamped round the edge, the shape becomes a rim of light
  const s = shape(c, px, css, RADIANT_GOLD);
  a.globalAlpha = 0.3;
  const far = Math.max(2, px * 0.03);
  for (let i = 0; i < 12; i++) a.drawImage(scratch!, Math.cos((i / 12) * TAU) * far, Math.sin((i / 12) * TAU) * far);
  a.globalAlpha = 1;
  s.fillStyle = '#FFE48C';
  s.fillRect(0, 0, px, px);
  const near = Math.max(1, px * 0.014);
  for (let i = 0; i < 8; i++) a.drawImage(scratch!, Math.cos((i / 8) * TAU) * near, Math.sin((i / 8) * TAU) * near);
  drawSpecimenSprite(a, c, px / 2, px / 2, px, css, false);

  // white gold from the core outwards, kept inside the stone; its own colour stays at the edges
  const core = s.createRadialGradient(px * 0.5, px * 0.42, 0, px * 0.5, px * 0.44, px * 0.46);
  core.addColorStop(0, 'rgba(255,242,196,1)');
  core.addColorStop(0.32, 'rgba(255,226,146,0.7)');
  core.addColorStop(0.7, 'rgba(255,206,92,0.34)');
  core.addColorStop(1, 'rgba(255,196,70,0.16)');
  // The stone over itself first: deeper darks, richer colour. Gold laid flat over a green or blue
  // stone only turns it grey, so the gold comes as light and the hue stays the stone's own.
  s.globalCompositeOperation = 'source-over';
  s.clearRect(0, 0, px, px);
  drawSpecimenSprite(s, c, px / 2, px / 2, px, css, false);
  a.globalCompositeOperation = 'overlay';
  a.globalAlpha = 0.5;
  a.drawImage(scratch!, 0, 0);
  shape(c, px, css, '#FFFFFF');
  s.fillStyle = core;
  s.fillRect(0, 0, px, px);
  // light on a pale stone only bleaches it, so there the gold comes as colour
  const pale = Math.min(...rgb(c.color)) > 160;
  a.globalAlpha = pale ? 0.3 : 0.65;
  a.drawImage(scratch!, 0, 0);
  a.globalCompositeOperation = pale ? 'multiply' : 'screen';
  a.globalAlpha = pale ? 0.45 : 0.18;
  a.drawImage(scratch!, 0, 0);
  // its foot is gilded: that reads at once on every hue and leaves the stone alone
  shape(c, px, css, '#FFFFFF');
  const foot = s.createLinearGradient(0, px * 0.7, 0, px * 0.84);
  foot.addColorStop(0, 'rgba(255,184,40,0)');
  foot.addColorStop(1, 'rgba(255,184,40,1)');
  s.fillStyle = foot;
  s.fillRect(0, 0, px, px);
  a.globalCompositeOperation = 'color';
  a.globalAlpha = 0.85;
  a.drawImage(scratch!, 0, 0);
  a.globalCompositeOperation = 'soft-light';
  a.globalAlpha = 0.6;
  a.drawImage(scratch!, 0, 0);
  return remember(arts, key, art, KEEP);
}

const shades = new Map<string, HTMLCanvasElement>();
/** Its shadow behind glass: the shape alone, deep blue, small and a little soft. */
function shadeOf(c: CrystalDef): HTMLCanvasElement {
  const key = keyOf(c, 192);
  const hit = shades.get(key);
  if (hit) return hit;
  // (its own pictures first: a ration may run out between two)
  shape(c, 192, 96, '#123A63');
  const img = makeCanvas(192, 192);
  img.getContext('2d')!.drawImage(scratch!, 0, 0);
  return remember(shades, key, img, 4);
}

/** The crystal still shut in its shell, at (x, y): a shadow, and `wake` (0 to 1) of the light that wakes in it. */
export function drawRadiantShade(ctx: Ctx, c: CrystalDef, x: number, y: number, size: number, wake: number, mirror: boolean): void {
  const h = size / 2;
  ctx.save();
  ctx.translate(x, y);
  if (mirror) ctx.scale(-1, 1);
  ctx.drawImage(shadeOf(c), -h, -h, size, size);
  if (wake > 0) {
    ctx.globalAlpha *= wake * 0.8;
    drawSpecimenSprite(ctx, c, 0, 0, size, size, false);
  }
  ctx.restore();
}

/** Paint it ahead of time, on a quiet frame. */
export function warmRadiant(ctx: Ctx, c: CrystalDef, rest: number): void {
  glowSprite(RADIANT_LIGHT);
  glowSprite(RADIANT_GOLD);
  const px = bucket(rest * dprOf(ctx));
  litOf(c, px, rest);
  artOf(c, px, rest);
}

/** Seconds from one sweep of light to the next, and how long it takes to cross. */
const SWEEP_EVERY = 2.6;
const SWEEP_FOR = 1.1;
const GLINTS = 8;

/** The crystal itself, centred at (x, y) in a size x size box; `rest` is the size it settles at. */
export function drawRadiantSprite(ctx: Ctx, c: CrystalDef, x: number, y: number, size: number, rest: number, time: number): void {
  if (size <= 1) return;
  const px = bucket(rest * dprOf(ctx));
  const h = size / 2;
  ctx.drawImage(artOf(c, px, rest), x - h, y - h, size, size);
  if (reducedMotion()) return;
  const at = (time + c.slot * 0.4) % SWEEP_EVERY;
  if (at >= SWEEP_FOR) return;
  const lit = litOf(c, px, rest);
  // two bands, one inside the other: a soft edge without a gradient
  const mid = -h * 1.4 + (at / SWEEP_FOR) * size * 1.4;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= 0.34;
  for (let i = 0; i < 2; i++) {
    const half = h * (i ? 0.1 : 0.22);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x + mid - half + h * 0.35, y - h);
    ctx.lineTo(x + mid + half + h * 0.35, y - h);
    ctx.lineTo(x + mid + half - h * 0.35, y + h);
    ctx.lineTo(x + mid - half - h * 0.35, y + h);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(lit, x - h, y - h, size, size);
    ctx.restore();
  }
  ctx.restore();
}

/** Point glints on its own tips, two or three alight at a time. `mirror` flips them with the stone. */
export function drawRadiantGlints(ctx: Ctx, c: CrystalDef, x: number, y: number, size: number, time: number, mirror = false): void {
  const tips = CRYSTAL_TIPS[c.id];
  if (!tips || tips.length === 0) return;
  const h = size / 2;
  for (let i = 0; i < GLINTS; i++) {
    const tip = tips[i % tips.length]!;
    // the second time round a tip, the glint sits a little inside it
    const k = i < tips.length ? 1 : 0.55 - 0.18 * Math.floor(i / tips.length - 1);
    const wave = reducedMotion() ? (i < 3 ? 0.8 : 0) : Math.sin(time * 1.9 + i * 2.4);
    if (wave < 0.25) continue;
    const s = clamp((wave - 0.25) / 0.75);
    sparkle(ctx, x + tip[0] * h * k * (mirror ? -1 : 1), y + tip[1] * h * k, size * (0.05 + 0.055 * s), '#FFFDF0', s);
  }
}

/** For the menus: the shining crystal on its own soft light. */
export function drawRadiantCrystal(ctx: Ctx, c: CrystalDef, x: number, y: number, size: number, time: number): void {
  ctx.save();
  const halo = size * 0.62;
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.5 + (reducedMotion() ? 0 : 0.08 * Math.sin(time * 1.7));
  ctx.drawImage(glowSprite(RADIANT_GOLD), x - halo, y - halo, halo * 2, halo * 2);
  ctx.restore();
  drawRadiantSprite(ctx, c, x, y, size, size, time);
  drawRadiantGlints(ctx, c, x, y, size, time);
}
