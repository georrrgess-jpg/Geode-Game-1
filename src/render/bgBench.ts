/**
 * The workbench (static layer): the same plane in every era. A rendered surface laid in light
 * perspective, the display stand under the geode, a bevelled front edge, a plain apron behind the
 * sweep meter and drawers below, with a few things at the far edges.
 */
import { type Ctx, type Geo, ao, clamp, glow, rgba, rng, shadow, vGrad } from './bgPaint';
import { FRAMES, art, place } from './bgArt';
import { ERA_PALETTES } from './palettes';

/** The bench picture stacks three bands; these are their heights in its own units, from the foot. */
const SHEET = { width: 6.4, height: 4.2 };

/** Lay the slice of the sheet between heights z0 and z1 over a destination rectangle. */
export function band(
  ctx: Ctx, img: HTMLImageElement, z0: number, z1: number, x: number, y: number, w: number, h: number,
): void {
  const k = img.naturalHeight / SHEET.height;
  ctx.drawImage(img, 0, (SHEET.height - z1) * k, img.naturalWidth, (z1 - z0) * k, x, y, w, h);
}

/** Repeat a slice across the canvas, centred on the stone. */
function across(
  ctx: Ctx, g: Geo, img: HTMLImageElement, z0: number, z1: number, y: number, tw: number, h: number,
): void {
  let x = g.cx - tw / 2;
  while (x > 0) x -= tw;
  for (; x < g.W; x += tw) band(ctx, img, z0, z1, x, y, tw + 0.6, h);
}

/** Width on screen of one repeat of the bench picture. */
const tileWidth = (g: Geo): number => 340 * g.s;

function benchTop(ctx: Ctx, g: Geo, era: number, img: HTMLImageElement | null, pool: string | null): void {
  const [dark, , light] = ERA_PALETTES[era]!.bench;
  const depth = g.frontY - g.backY;
  ctx.fillStyle = ERA_PALETTES[era]!.bench[1];
  ctx.fillRect(0, g.backY, g.W, depth);
  if (img) {
    // Hair-thin strips that widen toward the viewer, so the joints converge. On a sharp screen two
    // to the pixel, or the slanted joints come out as a row of dots.
    const n = Math.max(12, Math.round(depth * clamp(ctx.getTransform?.().a ?? 1, 1, 2)));
    for (let i = 0; i < n; i++) {
      const tw = tileWidth(g) * (0.78 + 0.3 * ((i + 0.5) / n));
      const z1 = 3.67 - (1.74 * i) / n;
      across(ctx, g, img, z1 - 1.74 / n, z1, g.backY + (depth * i) / n, tw, depth / n + 0.7);
    }
  }
  ao(ctx, 0, g.backY, g.W, depth * 0.55, 'top', 0.6);
  // Key light: a patch from the window falling across the surface, or the light of the place round the stand.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, g.backY, g.W, depth);
  ctx.clip();
  ctx.globalCompositeOperation = 'screen';
  if (pool) {
    ctx.translate(g.cx, g.benchY + depth * 0.04);
    ctx.scale(1, 0.34);
    glow(ctx, 0, 0, g.r * 2.1, pool, 0.42);
  } else {
    ctx.translate(g.cx - g.r * 0.75, g.benchY - g.r * 0.08);
    ctx.scale(1, 0.3);
    glow(ctx, 0, 0, g.r * 1.9, '255,224,170', 0.28);
  }
  ctx.restore();
  ctx.fillStyle = rgba(dark, 0.9);
  ctx.fillRect(0, g.backY - 1.5, g.W, 3);
  ctx.fillStyle = rgba(light, 0.6);
  ctx.fillRect(0, g.backY + 1.6, g.W, 1.3);
}

/** The turned stand under the rock. */
function plinth(ctx: Ctx, g: Geo, era: number, light: string | null): void {
  if (g.frontY - g.backY < 24) return;
  const s = g.s;
  const rx = Math.min(g.r * 1.3, g.W * 0.45);
  const cy = g.benchY + g.r * 0.02;
  const ry = clamp(Math.min(rx * 0.22, (g.frontY - cy - 2) / 1.75), 8, 34);
  // shadow, and coloured light spilling onto the bench
  shadow(ctx, g.cx + 5 * s, cy + ry * 0.9, rx * 1.14, ry * 1.2, 0.55);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.translate(g.cx, cy + ry * 0.5);
  ctx.scale(1, (ry * 1.9) / (rx * 1.35));
  glow(ctx, 0, 0, rx * 1.35, light ?? ERA_PALETTES[era]!.glow, 0.26);
  ctx.restore();
  place(ctx, art(`plinth-${era}`), FRAMES.plinth, g.cx, cy, rx, ry / 0.22);
}

/** Two small groups at the far edges, clear of the geode and of the buddies. */
function edgeProps(ctx: Ctx, g: Geo, era: number): void {
  const s = g.s;
  const x = g.W - 27 * s;
  const y = g.backY + Math.max(10 * s, (g.frontY - g.backY) * 0.22);
  shadow(ctx, x + 3 * s, y + 1, 21 * s, 6 * s, 0.5);
  place(ctx, art(`props-${era}`), FRAMES.props, x, y, s);
  const scraps = art('scraps');
  if (!scraps) return;
  const row = scraps.naturalHeight / 6;
  const ly = g.frontY - 9 * s;
  shadow(ctx, 30 * s, ly + 3 * s, 24 * s, 5 * s, 0.28);
  ctx.drawImage(scraps, 0, era * row, scraps.naturalWidth, row, 0, ly - 12 * s, 60 * s, 24 * s);
}

/** The rounded front edge: a bright bevel, worn pale where hands and tools have rubbed it. */
function bevel(ctx: Ctx, g: Geo, dark: string, light: string): void {
  const s = g.s;
  const h = Math.min(g.lipH, 7 * s);
  ctx.fillStyle = vGrad(ctx, g.frontY - 1, g.frontY + h, [
    [0, rgba(light, 0.95)], [0.3, rgba(light, 0.5)], [0.62, rgba(dark, 0.05)], [1, rgba(dark, 0.6)],
  ]);
  ctx.fillRect(0, g.frontY - 1, g.W, h + 1);
  const rand = rng(77);
  ctx.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const x = rand() * g.W;
    const w = (5 + rand() * 20) * s;
    ctx.beginPath();
    ctx.moveTo(x, g.frontY + 0.4 * s);
    ctx.lineTo(x + w, g.frontY + (0.2 + rand() * 0.9) * s);
    ctx.lineWidth = (0.8 + rand() * 1.3) * s;
    ctx.strokeStyle = `rgba(255,248,224,${0.3 + rand() * 0.5})`;
    ctx.stroke();
  }
  ctx.fillStyle = rgba(dark, 0.55);
  ctx.fillRect(0, g.frontY - 2.2, g.W, 1.2);
}

/** Front edge of the bench top, the apron behind the meter and the drawers below. */
function front(ctx: Ctx, g: Geo, era: number, img: HTMLImageElement | null): void {
  const s = g.s;
  const tw = tileWidth(g);
  const lip = g.frontY + g.lipH;
  const [dark, base, light] = ERA_PALETTES[era]!.front;
  ctx.fillStyle = vGrad(ctx, lip, g.H, [[0, base], [1, dark]]);
  ctx.fillRect(0, lip, g.W, g.H - lip);
  // Plain panelling behind the sweep meter (no detail: it must vanish cleanly under the re-cut dial).
  const y = g.bar ? g.bar.y + g.bar.h + 12 * s : lip + 10 * s;
  if (img) {
    across(ctx, g, img, 1.455, 1.535, lip, tw, y - lip);
    const dh = (1.45 * tw) / SHEET.width;
    for (let row = 0, yy = y; yy < g.H && row < 4; row++, yy += dh) across(ctx, g, img, 0, 1.45, yy, tw, dh + 0.5);
  }
  ao(ctx, 0, lip, g.W, 20 * s, 'top', 0.65);
  if (img) across(ctx, g, img, 1.545, 1.905, g.frontY - 1, tw, g.lipH + 1);
  bevel(ctx, g, dark, light);
  ctx.fillStyle = rgba(dark, 0.95);
  ctx.fillRect(0, lip, g.W, 2);
  ao(ctx, 0, g.bottom - 26 * s, g.W, 26 * s, 'bottom', 0.4);
}

/** The scenery steps back behind the rock: a soft dark ring of shade with a breath of light round it. */
function rockShade(ctx: Ctx, g: Geo, light: string): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, g.W, g.backY);
  ctx.clip();
  ctx.globalCompositeOperation = 'screen';
  glow(ctx, g.cx, g.gy - g.r * 0.2, g.r * 2.3, light, 0.16);
  ctx.globalCompositeOperation = 'multiply';
  ctx.translate(g.cx, g.gy + g.r * 0.05);
  const v = ctx.createRadialGradient(0, 0, g.r * 0.5, 0, 0, g.r * 1.75);
  v.addColorStop(0, 'rgba(26,18,40,0.58)');
  v.addColorStop(0.5, 'rgba(30,20,44,0.46)');
  v.addColorStop(0.75, 'rgba(34,24,48,0.18)');
  v.addColorStop(1, 'rgba(40,28,50,0)');
  ctx.fillStyle = v;
  ctx.fillRect(-g.r * 1.75, -g.r * 1.75, g.r * 3.5, g.r * 3.5);
  ctx.restore();
}

/** The lamp's beam: soft shafts from the upper left that end in a pool round the stand. */
function lampBeam(ctx: Ctx, g: Geo, light: string): void {
  const { cx, r } = g;
  const y0 = g.top - r * 0.2;
  const y1 = g.benchY + r * 0.2;
  const x0 = cx - r * 1.5;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  // many thin layers: the edges of the beam stay soft
  for (let i = 0; i < 12; i++) {
    const k = 1 - i / 12;
    const w0 = 0.42 * k;
    const w1 = 1.35 * k;
    const a = 0.034;
    const fall = ctx.createLinearGradient(x0, y0, cx, y1);
    fall.addColorStop(0, `rgba(${light},${a * 1.7})`);
    fall.addColorStop(0.7, `rgba(${light},${a})`);
    fall.addColorStop(1, `rgba(${light},0)`);
    ctx.beginPath();
    ctx.moveTo(x0 - r * w0, y0);
    ctx.lineTo(x0 + r * w0, y0);
    ctx.lineTo(cx + r * w1, y1);
    ctx.lineTo(cx - r * w1, y1);
    ctx.closePath();
    ctx.fillStyle = fall;
    ctx.fill();
  }
  ctx.translate(cx - r * 0.1, g.benchY + r * 0.08);
  ctx.scale(1, 0.3);
  glow(ctx, 0, 0, r * 1.9, '255,206,128', 0.4);
  ctx.restore();
}

/** What the bench takes from the place it stands at. */
export interface Outdoors {
  /** Its light, "r,g,b". */
  light: string;
  /** Paints its plants and stones round the ends of the bench. */
  dressing: () => void;
}

/** The bench from back to front, in parts that can each have a frame of their own. */
export function benchSteps(ctx: Ctx, g: Geo, era: number, out: Outdoors | null = null): Array<() => void> {
  const light = out ? out.light : null;
  return [
    () => {
      // It stands on the ground there: shade gathers behind it.
      if (out) {
        rockShade(ctx, g, out.light);
        ao(ctx, 0, g.backY - 20 * g.s, g.W, 20 * g.s, 'bottom', 0.5);
      }
      benchTop(ctx, g, era, art(`bench-${era}`), light);
    },
    () => {
      plinth(ctx, g, era, light);
      if (light) lampBeam(ctx, g, '255,216,146');
      // Where the geode rests.
      shadow(ctx, g.cx + g.r * 0.08, g.gy + g.r * 0.9, g.r * 0.95, g.r * 0.17, 0.45);
      shadow(ctx, g.cx, g.gy + g.r * 0.86, g.r * 0.68, g.r * 0.09, 0.55);
      edgeProps(ctx, g, era);
    },
    () => {
      front(ctx, g, era, art(`bench-${era}`));
      out?.dressing();
    },
  ];
}

export function paintBench(ctx: Ctx, g: Geo, era: number): void {
  for (const step of benchSteps(ctx, g, era)) step();
}
