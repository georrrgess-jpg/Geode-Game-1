/** The framed window of each era: same size and place, finer joinery and a richer view as you rise. */
import {
  type Ctx, type Geo, type Rect, ao, circle, glow, ink, leaf, metal, poly, rng, rr, slab, sparkle, stud, tone, vGrad,
  wood,
} from './bgPaint';
import { plant } from './bgProps';
import { ERA_PALETTES } from './palettes';

/** Outline of the glass, grown by `grow` px on every side. */
export function glassPath(ctx: Ctx, r: Rect, era: number, grow = 0): void {
  const x = r.x - grow;
  const y = r.y - grow;
  const w = r.w + grow * 2;
  const h = r.h + grow * 2;
  ctx.beginPath();
  if (era < 2) {
    ctx.rect(x, y, w, h);
    return;
  }
  const rise = Math.min(w * 0.5, h * 0.42);
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + rise);
  if (era === 5) {
    ctx.bezierCurveTo(x, y + rise * 0.45, x + w * 0.3, y + rise * 0.22, x + w / 2, y);
    ctx.bezierCurveTo(x + w * 0.7, y + rise * 0.22, x + w, y + rise * 0.45, x + w, y + rise);
  } else {
    ctx.ellipse(x + w / 2, y + rise, w / 2, rise, 0, Math.PI, Math.PI * 2);
  }
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
}

function sky(ctx: Ctx, r: Rect, stops: Array<[number, string]>): void {
  ctx.fillStyle = vGrad(ctx, r.y, r.y + r.h, stops);
  ctx.fillRect(r.x, r.y, r.w, r.h);
}

function hill(ctx: Ctx, r: Rect, baseY: number, amp: number, phase: number, color: string): void {
  ctx.beginPath();
  ctx.moveTo(r.x, r.y + r.h);
  for (let i = 0; i <= 12; i++) ctx.lineTo(r.x + (r.w * i) / 12, baseY + Math.sin(i * 0.55 + phase) * amp);
  ctx.lineTo(r.x + r.w, r.y + r.h);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

/** A pitched roof block; returns nothing, lights a warm pane now and then. */
function house(ctx: Ctx, x: number, y: number, w: number, bottom: number, roof: number, color: string, lit: boolean, s: number): void {
  poly(ctx, [[x, y], [x + w / 2, y - roof], [x + w, y], [x + w, bottom], [x, bottom]]);
  ctx.fillStyle = color;
  ctx.fill();
  if (lit) {
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(x + w * 0.3, y + 5 * s, 4.5 * s, 6 * s);
    ctx.fillRect(x + w * 0.62, y + 5 * s, 4.5 * s, 6 * s);
  }
}

type View = (ctx: Ctx, r: Rect, s: number) => void;

const VIEWS: View[] = [
  // Dusk over rooftops.
  (ctx, r, s) => {
    sky(ctx, r, [[0, '#2f2350'], [0.55, '#8b4a68'], [0.85, '#e58a54'], [1, '#ffc27a']]);
    glow(ctx, r.x + r.w * 0.68, r.y + r.h * 0.68, r.w * 0.6, '255,196,120', 0.85);
    circle(ctx, r.x + r.w * 0.68, r.y + r.h * 0.68, 11 * s);
    ctx.fillStyle = '#ffe2ac';
    ctx.fill();
    house(ctx, r.x - 4, r.y + r.h * 0.76, r.w * 0.44, r.y + r.h, 15 * s, '#3b2342', true, s);
    house(ctx, r.x + r.w * 0.36, r.y + r.h * 0.85, r.w * 0.34, r.y + r.h, 12 * s, '#2b1832', false, s);
    ctx.fillStyle = '#2b1832';
    ctx.fillRect(r.x + r.w * 0.8, r.y + r.h * 0.66, 8 * s, r.h * 0.3);
    house(ctx, r.x + r.w * 0.66, r.y + r.h * 0.83, r.w * 0.4, r.y + r.h, 16 * s, '#3b2342', true, s);
  },
  // Bright day over green hills.
  (ctx, r, s) => {
    sky(ctx, r, [[0, '#4fade8'], [0.7, '#bde8f8'], [1, '#fdf0c4']]);
    glow(ctx, r.x + r.w * 0.24, r.y + r.h * 0.2, r.w * 0.5, '255,246,190', 0.95);
    circle(ctx, r.x + r.w * 0.24, r.y + r.h * 0.2, 9 * s);
    ctx.fillStyle = '#fff8d4';
    ctx.fill();
    hill(ctx, r, r.y + r.h * 0.63, 7 * s, 0.6, '#9fd070');
    hill(ctx, r, r.y + r.h * 0.76, 8 * s, 3.4, '#64aa50');
    const tx = r.x + r.w * 0.74;
    const ty = r.y + r.h * 0.68;
    ctx.fillStyle = '#6b4326';
    ctx.fillRect(tx - 2.5 * s, ty, 5 * s, 20 * s);
    for (const [dx, dy, k] of [[0, -6, 13], [-10, 2, 9.5], [10, 2, 9.5]] as const) {
      circle(ctx, tx + dx * s, ty + dy * s, k * s);
      ctx.fillStyle = '#3f8c46';
      ctx.fill();
      circle(ctx, tx + (dx - 3) * s, ty + (dy - 3) * s, k * 0.5 * s);
      ctx.fillStyle = 'rgba(180,230,130,0.55)';
      ctx.fill();
    }
    hill(ctx, r, r.y + r.h * 0.9, 5 * s, 1.8, '#468a3c');
  },
  // Golden afternoon over the old town.
  (ctx, r, s) => {
    sky(ctx, r, [[0, '#6593c6'], [0.55, '#f3cd92'], [1, '#f7a45e']]);
    glow(ctx, r.x + r.w * 0.3, r.y + r.h * 0.45, r.w * 0.65, '255,226,150', 0.95);
    const rand = rng(8);
    for (const [row, color] of [[0.68, '#a5677a'], [0.82, '#66405a']] as const) {
      for (let x = r.x - 6; x < r.x + r.w; ) {
        const w = (20 + rand() * 18) * s;
        const y = r.y + r.h * (row + rand() * 0.07 - 0.035);
        house(ctx, x, y, w, r.y + r.h, (10 + rand() * 9) * s, color, rand() < 0.5, s);
        x += w;
      }
    }
    // Clock tower.
    ctx.fillStyle = '#66405a';
    ctx.fillRect(r.x + r.w * 0.68, r.y + r.h * 0.45, 15 * s, r.h * 0.55);
    poly(ctx, [[r.x + r.w * 0.68 - 2, r.y + r.h * 0.45], [r.x + r.w * 0.68 + 7.5 * s, r.y + r.h * 0.45 - 16 * s],
      [r.x + r.w * 0.68 + 15 * s + 2, r.y + r.h * 0.45]]);
    ctx.fill();
    circle(ctx, r.x + r.w * 0.68 + 7.5 * s, r.y + r.h * 0.52, 4.6 * s);
    ctx.fillStyle = '#fff0c4';
    ctx.fill();
  },
  // Moonlit night.
  (ctx, r, s) => {
    sky(ctx, r, [[0, '#0d0f36'], [0.65, '#2a2a70'], [1, '#7059a0']]);
    const rand = rng(12);
    for (let i = 0; i < 20; i++) {
      sparkle(ctx, r.x + rand() * r.w, r.y + rand() * r.h * 0.65, (0.8 + rand() * 1.8) * s,
        `rgba(255,248,230,${0.45 + rand() * 0.45})`);
    }
    const mx = r.x + r.w * 0.68;
    const my = r.y + r.h * 0.28;
    glow(ctx, mx, my, r.w * 0.5, '200,215,255', 0.6);
    circle(ctx, mx, my, 12 * s);
    ctx.fillStyle = '#f4f2dc';
    ctx.fill();
    for (const [dx, dy, k] of [[-4, -3, 2.8], [3, 4, 2], [5, -5, 1.4]] as const) {
      circle(ctx, mx + dx * s, my + dy * s, k * s);
      ctx.fillStyle = 'rgba(178,174,162,0.6)';
      ctx.fill();
    }
    hill(ctx, r, r.y + r.h * 0.73, 12 * s, 2.2, '#2b2158');
    hill(ctx, r, r.y + r.h * 0.86, 8 * s, 4.4, '#16123a');
  },
  // The garden, deep and green.
  (ctx, r, s) => {
    sky(ctx, r, [[0, '#59aee0'], [0.6, '#bfe9ee'], [1, '#fbf2c6']]);
    glow(ctx, r.x + r.w * 0.7, r.y + r.h * 0.22, r.w * 0.55, '255,246,190', 0.95);
    hill(ctx, r, r.y + r.h * 0.56, 8 * s, 1.1, '#8cc795');
    hill(ctx, r, r.y + r.h * 0.68, 6 * s, 4, '#549d6a');
    // Clipped topiary and a little fountain.
    for (const x of [0.16, 0.84]) {
      for (const [dy, k] of [[0.56, 8], [0.67, 11]] as const) {
        circle(ctx, r.x + r.w * x, r.y + r.h * dy, k * s);
        ctx.fillStyle = '#2f7a4c';
        ctx.fill();
      }
      ctx.fillStyle = '#6b4a2c';
      ctx.fillRect(r.x + r.w * x - 1.5 * s, r.y + r.h * 0.7, 3 * s, r.h * 0.12);
    }
    const cx = r.x + r.w * 0.5;
    const cy = r.y + r.h * 0.78;
    ctx.fillStyle = '#e9e4d2';
    rr(ctx, cx - 17 * s, cy, 34 * s, 8 * s, 3);
    ctx.fill();
    ctx.fillRect(cx - 3 * s, cy - 14 * s, 6 * s, 14 * s);
    rr(ctx, cx - 9 * s, cy - 17 * s, 18 * s, 4 * s, 2);
    ctx.fill();
    for (const d of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 17 * s);
      ctx.quadraticCurveTo(cx + d * 10 * s, cy - 30 * s, cx + d * 13 * s, cy - 2);
      ink(ctx, 1.6 * s, 'rgba(235,252,255,0.85)');
    }
    hill(ctx, r, r.y + r.h * 0.9, 3 * s, 2, '#3c8052');
    const rand = rng(31);
    for (let i = 0; i < 22; i++) {
      circle(ctx, r.x + rand() * r.w, r.y + r.h * (0.9 + rand() * 0.08), (1.4 + rand() * 1.4) * s);
      ctx.fillStyle = ['#ff8fb4', '#ffd85a', '#ffffff'][i % 3]!;
      ctx.fill();
    }
  },
  // Aurora over crystal peaks.
  (ctx, r, s) => {
    sky(ctx, r, [[0, '#080626'], [0.55, '#231a66'], [1, '#6a3f9c']]);
    for (const [dx, dy, k, rgb] of [[0.26, 0.34, 0.6, '90,235,215'], [0.74, 0.5, 0.65, '220,110,255']] as const) {
      glow(ctx, r.x + r.w * dx, r.y + r.h * dy, r.w * k, rgb, 0.42);
    }
    const rand = rng(14);
    for (let i = 0; i < 24; i++) {
      sparkle(ctx, r.x + rand() * r.w, r.y + rand() * r.h * 0.7, (0.7 + rand() * 2.2) * s,
        ['#ffffff', '#b9f4ff', '#ffd9f4'][i % 3]!);
    }
    for (const [x, w, h, c] of [[0.08, 0.3, 0.3, '#4a3a96'], [0.34, 0.22, 0.2, '#5d46b0'], [0.54, 0.28, 0.36, '#4a3a96'],
      [0.8, 0.3, 0.26, '#5d46b0']] as const) {
      const px = r.x + r.w * x;
      const by = r.y + r.h;
      const ph = r.h * h;
      poly(ctx, [[px, by], [px + r.w * w * 0.4, by - ph], [px + r.w * w * 0.56, by - ph * 0.72], [px + r.w * w, by]]);
      ctx.fillStyle = c;
      ctx.fill();
      poly(ctx, [[px + r.w * w * 0.4, by - ph], [px + r.w * w * 0.56, by - ph * 0.72], [px + r.w * w * 0.46, by]]);
      ctx.fillStyle = 'rgba(190,235,255,0.35)';
      ctx.fill();
    }
  },
];

/** Recess and drop shadow on the wall around the window (base layer only). */
export function paintWindowShadow(ctx: Ctx, g: Geo, era: number): void {
  const s = g.s;
  ctx.save();
  ctx.translate(5 * s, 7 * s);
  glassPath(ctx, g.win, era, 12 * s);
  ctx.fillStyle = 'rgba(12,5,16,0.34)';
  ctx.fill();
  ctx.restore();
  glassPath(ctx, g.win, era, 13 * s);
  ctx.fillStyle = 'rgba(12,5,16,0.22)';
  ctx.fill();
}

export function paintWindowView(ctx: Ctx, g: Geo, era: number): void {
  const r = g.win;
  ctx.save();
  glassPath(ctx, r, era);
  ctx.clip();
  VIEWS[era]!(ctx, r, g.s);
  // Recess shade from the upper left.
  ao(ctx, r.x, r.y, r.w, 16 * g.s, 'top', 0.45);
  ao(ctx, r.x, r.y, 12 * g.s, r.h, 'left', 0.4);
  ctx.restore();
}

/** One wooden or metal glazing bar. */
function bar(ctx: Ctx, path: () => void, w: number, color: string): void {
  ctx.lineCap = 'butt';
  path();
  ctx.lineWidth = w + 3;
  ctx.strokeStyle = '#1E1B2E';
  ctx.stroke();
  path();
  ctx.lineWidth = w;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function glazing(ctx: Ctx, g: Geo, era: number): void {
  const r = g.win;
  const s = g.s;
  const [base] = ERA_PALETTES[era]!.frame;
  const color = era === 4 ? '#f3eedd' : era === 3 || era === 5 ? '#d9a93f' : era === 2 ? '#d6a23c' : tone(base, 0.1);
  const w = (era >= 2 ? 2.6 : 4) * s;
  const mid = r.x + r.w / 2;
  const hy = r.y + r.h * (era >= 2 ? Math.min(0.42, (r.w * 0.5) / r.h) : 0.46);
  ctx.save();
  glassPath(ctx, r, era);
  ctx.clip();
  bar(ctx, () => { ctx.beginPath(); ctx.moveTo(mid, era >= 2 ? hy : r.y); ctx.lineTo(mid, r.y + r.h); }, w, color);
  bar(ctx, () => { ctx.beginPath(); ctx.moveTo(r.x, hy); ctx.lineTo(r.x + r.w, hy); }, w, color);
  if (era >= 2) {
    // Fanlight spokes under the arch.
    for (const k of [0.25, 0.5, 0.75]) {
      const a = Math.PI + k * Math.PI;
      bar(ctx, () => {
        ctx.beginPath();
        ctx.moveTo(mid, hy);
        ctx.lineTo(mid + Math.cos(a) * r.w, hy + Math.sin(a) * r.w);
      }, w * 0.8, color);
    }
    bar(ctx, () => { ctx.beginPath(); ctx.arc(mid, hy, r.w * 0.17, Math.PI, 0); }, w * 0.8, color);
  }
  // Reflections across the glass.
  ctx.strokeStyle = 'rgba(255,255,255,0.13)';
  ctx.lineCap = 'round';
  for (const [dx, len, lw] of [[0.16, 0.3, 7], [0.3, 0.17, 3]] as const) {
    ctx.lineWidth = lw * s;
    ctx.beginPath();
    ctx.moveTo(r.x + r.w * dx, r.y + r.h * 0.78);
    ctx.lineTo(r.x + r.w * (dx + len), r.y + r.h * 0.78 - r.w * len * 1.5);
    ctx.stroke();
  }
  ctx.restore();
}

/** Thick surround following the glass outline. */
function surround(ctx: Ctx, g: Geo, era: number): void {
  const r = g.win;
  const s = g.s;
  const [base, dark, light] = ERA_PALETTES[era]!.frame;
  const fw = (era === 0 ? 9 : 10) * s;
  const color = era === 2 ? '#d09c38' : era === 3 ? '#cf9f3a' : base;
  const hi = era === 2 || era === 3 ? '#ffe69c' : light;
  ctx.lineJoin = era < 2 ? 'miter' : 'round';
  glassPath(ctx, r, era, fw / 2);
  ctx.lineWidth = fw + 4.5;
  ctx.strokeStyle = '#1E1B2E';
  ctx.stroke();
  glassPath(ctx, r, era, fw / 2);
  ctx.lineWidth = fw;
  ctx.strokeStyle = color;
  ctx.stroke();
  glassPath(ctx, r, era, fw * 0.72);
  ctx.lineWidth = fw * 0.22;
  ctx.strokeStyle = hi;
  ctx.stroke();
  glassPath(ctx, r, era, fw * 0.24);
  ctx.lineWidth = fw * 0.16;
  ctx.strokeStyle = era === 2 || era === 3 ? '#8a5d18' : dark;
  ctx.stroke();
  ctx.lineJoin = 'round';
}

function sill(ctx: Ctx, g: Geo, era: number): void {
  const r = g.win;
  const s = g.s;
  const [base, dark, light] = ERA_PALETTES[era]!.frame;
  const x = r.x - 14 * s;
  const w = r.w + 28 * s;
  const y = r.y + r.h + 2 * s;
  const h = 11 * s;
  ctx.fillStyle = 'rgba(12,5,16,0.34)';
  rr(ctx, x + 6 * s, y + h, w - 6 * s, 9 * s, 4);
  ctx.fill();
  slab(ctx, x, y, w, h, 3, era === 5 ? '#d8a843' : era === 3 ? '#5b2320' : base, 2.4);
  if (era < 2) {
    wood(ctx, x + 2, y + 2, w - 4, h - 4, { base, dark, light, seed: 90 + era, grain: 0.7 });
    ctx.fillStyle = 'rgba(255,235,200,0.35)';
    ctx.fillRect(x + 3, y + 2, w - 6, 1.6);
  }
  if (era >= 3) {
    ctx.fillStyle = metal(ctx, x, x + w, ERA_PALETTES[era]!.trim[0], ERA_PALETTES[era]!.trim[1]);
    ctx.fillRect(x + 2, y + h * 0.6, w - 4, 2.2 * s);
  }
}

/** The crate window is patched up with one crooked board. */
function patch(ctx: Ctx, g: Geo): void {
  const r = g.win;
  const s = g.s;
  const [base, dark, light] = ERA_PALETTES[0]!.frame;
  ctx.save();
  ctx.translate(r.x + r.w / 2, r.y + r.h * 0.78);
  ctx.rotate(-0.2);
  const w = r.w + 28 * s;
  ctx.fillStyle = 'rgba(12,5,16,0.4)';
  ctx.fillRect(-w / 2 + 4, -4 * s, w, 14 * s);
  wood(ctx, -w / 2, -7 * s, w, 14 * s, { base: tone(base, 0.12), dark, light, seed: 95, knots: 1 });
  rr(ctx, -w / 2, -7 * s, w, 14 * s, 2);
  ink(ctx, 2.4);
  for (const d of [-1, 1]) stud(ctx, d * (w / 2 - 7 * s), 0, 2.4 * s, '#3f3a37', '#b5aea4', 1.2);
  ctx.restore();
  // A crack in the pane.
  ctx.beginPath();
  const cx = r.x + r.w * 0.76;
  const cy = r.y + r.h * 0.2;
  for (const [dx, dy] of [[-14, 8], [8, 15], [13, -7], [-6, -12]] as const) {
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + dx * s * 0.55, cy + dy * s * 0.4);
    ctx.lineTo(cx + dx * s, cy + dy * s);
  }
  ink(ctx, 1, 'rgba(255,255,255,0.7)');
}

/** Crimson drapes tied back on a gold rod. */
function drapes(ctx: Ctx, g: Geo): void {
  const r = g.win;
  const s = g.s;
  const rodY = r.y - 9 * s;
  for (const d of [-1, 1]) {
    const edge = d < 0 ? r.x - 17 * s : r.x + r.w + 17 * s;
    const inner = edge - d * r.w * 0.34;
    const tie = r.y + r.h * 0.64;
    ctx.beginPath();
    ctx.moveTo(edge, rodY);
    ctx.lineTo(inner, rodY);
    ctx.bezierCurveTo(inner, r.y + r.h * 0.3, edge - d * 8 * s, tie - r.h * 0.18, edge - d * 7 * s, tie);
    ctx.bezierCurveTo(edge - d * 18 * s, r.y + r.h * 0.84, edge - d * 17 * s, r.y + r.h, edge - d * 18 * s, r.y + r.h + 18 * s);
    ctx.lineTo(edge + d * 3 * s, r.y + r.h + 14 * s);
    ctx.closePath();
    const grad = ctx.createLinearGradient(edge, 0, inner, 0);
    for (const [o, c] of [[0, '#5d0a22'], [0.3, '#b72846'], [0.52, '#7b1030'], [0.76, '#c23152'], [1, '#70092a']] as const) {
      grad.addColorStop(o, c);
    }
    ctx.fillStyle = grad;
    ctx.fill();
    ink(ctx, 2.4);
    rr(ctx, Math.min(edge, edge - d * 12 * s), tie - 4 * s, 12 * s, 8 * s, 3);
    ctx.fillStyle = '#e6b64c';
    ctx.fill();
    ink(ctx, 1.8);
  }
  rr(ctx, r.x - 22 * s, rodY - 5 * s, r.w + 44 * s, 6 * s, 3);
  ctx.fillStyle = metal(ctx, r.x - 22 * s, r.x + r.w + 22 * s, '#d9a53f', '#fff0ae');
  ctx.fill();
  ink(ctx, 1.8);
  for (const x of [r.x - 22 * s, r.x + r.w + 22 * s]) stud(ctx, x, rodY - 2 * s, 5 * s, '#a5701f', '#fff0b4', 1.8);
}

/** Climbing greenery over the conservatory arch. */
function climber(ctx: Ctx, g: Geo): void {
  const r = g.win;
  const s = g.s;
  const rand = rng(44);
  for (let i = 0; i < 26; i++) {
    const t = i / 25;
    const x = r.x - 9 * s + Math.sin(t * 2.1) * r.w * 0.45 * t;
    const y = r.y + r.h * 0.9 - t * (r.h * 0.92 + 4 * s);
    leaf(ctx, x + (rand() - 0.5) * 10 * s, y + (rand() - 0.5) * 8 * s, (8 + rand() * 7) * s, rand() * 6.28,
      ['#3f9050', '#5cae58', '#82c964'][i % 3]!, 1.3);
    if (i % 6 === 3) {
      circle(ctx, x, y, 3.4 * s);
      ctx.fillStyle = '#ff9dbd';
      ctx.fill();
      ink(ctx, 1.1);
    }
  }
}

/** Everything that sits in front of the glass. Also re-drawn over the window's moving scenery. */
export function paintWindowFrame(ctx: Ctx, g: Geo, era: number): void {
  const r = g.win;
  const s = g.s;
  glazing(ctx, g, era);
  surround(ctx, g, era);
  if (era === 0) {
    patch(ctx, g);
    for (const [x, y] of [[r.x - 4.5 * s, r.y - 4.5 * s], [r.x + r.w + 4.5 * s, r.y - 4.5 * s]] as const) {
      stud(ctx, x, y, 2.6 * s, '#3f3a37', '#b5aea4', 1.2);
    }
  } else if (era === 1) {
    slab(ctx, r.x - 16 * s, r.y - 16 * s, r.w + 32 * s, 12 * s, 3, ERA_PALETTES[1]!.frame[0], 2.4);
    for (const x of [r.x - 9 * s, r.x + r.w + 9 * s]) stud(ctx, x, r.y - 10 * s, 2.8 * s, '#2f8f86', '#c4f4ea', 1.2);
  } else if (era === 5) {
    const x = r.x + r.w / 2;
    poly(ctx, [[x, r.y - 24 * s], [x + 8 * s, r.y - 11 * s], [x, r.y - 1 * s], [x - 8 * s, r.y - 11 * s]]);
    ctx.fillStyle = '#8ae8ff';
    ctx.fill();
    ink(ctx, 2.2);
    sparkle(ctx, x - 2 * s, r.y - 15 * s, 4 * s, '#ffffff');
    for (const px of [r.x - 5 * s, r.x + r.w + 5 * s]) {
      stud(ctx, px, r.y + Math.min(r.w * 0.5, r.h * 0.42), 4.6 * s, '#a5701f', '#fff0b4', 1.8);
    }
  }
  sill(ctx, g, era);
  if (era === 3) drapes(ctx, g);
  if (era === 4) {
    climber(ctx, g);
    ctx.save();
    ctx.translate(r.x + r.w * 0.82, r.y + r.h + 2 * s);
    ctx.scale(s * 0.62, s * 0.62);
    plant(ctx, 26, 22, '#c8673f', 16, '#ffd65a');
    ctx.restore();
  }
}
